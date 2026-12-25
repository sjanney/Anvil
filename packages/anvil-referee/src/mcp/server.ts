import { resolve } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { AuditError, audit } from "../audit";
import { LogError } from "../formats";
import { gitDirectory, repositoryRoot } from "../git";
import {
	checkData,
	leakText,
	ProtectedStore,
	registerSet,
	scoreSet,
	summary,
} from "../protected";
import { markdownReport, terminalSummary } from "../report";
import { compareValues } from "../verdict";

export const SERVER_NAME = "anvil-referee";
export const SERVER_VERSION = "0.1.0";

const cwd = z
	.string()
	.optional()
	.describe(
		"Absolute path of the repository. Default: the project folder of this session.",
	);
const direction = z
	.enum(["min", "max"])
	.describe("min if lower values are better, max if higher are better");

function folder(given: string | undefined) {
	return resolve(given ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
}

async function repository(given: string | undefined) {
	const root = await repositoryRoot(folder(given));
	if (!root)
		throw new Error(
			"This folder is not in a git repository. Pass cwd: the absolute path of the repository.",
		);
	return { root, store: new ProtectedStore(await gitDirectory(root)) };
}

function text(content: string, data: unknown) {
	return {
		content: [{ type: "text" as const, text: content }],
		structuredContent: { result: data },
	};
}

function failure(error: unknown) {
	const message =
		error instanceof AuditError && error.hint
			? `${error.message}\n${error.hint}`
			: error instanceof Error
				? error.message
				: String(error);
	return {
		content: [{ type: "text" as const, text: message }],
		isError: true,
	};
}

const auditInput = {
	log: z
		.string()
		.describe(
			"The loop's log: results.tsv of autoresearch, or .auto/log.jsonl of pi-autoresearch. Relative to cwd.",
		),
	cwd,
	command: z
		.string()
		.optional()
		.describe("Shell command that prints the metric, if not the loop's own"),
	metric: z.string().optional().describe("Name that the command prints"),
	direction: direction.optional(),
	steps: z
		.boolean()
		.optional()
		.describe("Check each kept change against the one before it"),
	repeats: z
		.number()
		.int()
		.min(2)
		.max(50)
		.optional()
		.describe("Runs of each commit. Default 3"),
	links: z
		.array(z.string())
		.optional()
		.describe("Paths that git ignores and the runs need, such as data"),
	timeoutMinutes: z
		.number()
		.int()
		.min(1)
		.optional()
		.describe("Most minutes for one run. Default 30"),
};

/** The referee's tools. A tool result never holds rows of a protected test set. */
export function createServer() {
	const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

	server.registerTool(
		"audit_plan",
		{
			description:
				"Plan an audit of an agent loop's kept results, and run nothing. Shows the commits, the command, the number of runs and what is unknown. Show this plan to the person before audit_run.",
			inputSchema: auditInput,
			annotations: { readOnlyHint: true, openWorldHint: false },
		},
		async (input) => runAudit(input, { dryRun: true }),
	);

	server.registerTool(
		"audit_run",
		{
			description:
				"Rerun the kept commits of an agent loop in temporary git worktrees, several times each, and say which results hold up. It runs the repository's code on this machine: show audit_plan to the person and get their OK first. It stops after maxMinutes (default 20); call it again with the same input to continue. The user's checkout is never changed.",
			inputSchema: {
				...auditInput,
				maxRuns: z
					.number()
					.int()
					.min(1)
					.optional()
					.describe("Most runs in this call"),
				maxMinutes: z
					.number()
					.int()
					.min(1)
					.optional()
					.describe("Most minutes in this call. Default 20"),
				fresh: z
					.boolean()
					.optional()
					.describe("Forget earlier runs of this audit"),
			},
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		async (input, { signal }) => runAudit(input, { dryRun: false, signal }),
	);

	server.registerTool(
		"compare",
		{
			description:
				"Say whether one setup beats another from repeated results, such as the scores of 3 seeds each. Uses Welch's t-test. tries is the number of setups compared against the same reference, so that luck across many tries is accounted for.",
			inputSchema: {
				candidate: z
					.array(z.number())
					.min(1)
					.describe("Results of the new setup"),
				reference: z
					.array(z.number())
					.min(1)
					.describe("Results of the setup to beat"),
				direction,
				tries: z.number().int().min(1).optional().describe("Default 1"),
			},
			annotations: { readOnlyHint: true, openWorldHint: false },
		},
		async ({ candidate, reference, direction, tries }) => {
			const result = compareValues(candidate, reference, {
				direction,
				tries: tries ?? 1,
			});
			const gain = result.gain
				? ` Gain ${format(result.gain.value)} (likely ${format(result.gain.low)} to ${format(result.gain.high)}).`
				: "";
			return text(`The candidate: ${result.text}.${gain}`, result);
		},
	);

	server.registerTool(
		"protected_list",
		{
			description:
				"List the protected test sets of a repository: rows, how often each was scored, and whether its file or scorer changed.",
			inputSchema: { cwd },
			annotations: { readOnlyHint: true, openWorldHint: false },
		},
		async (input) => {
			try {
				const { root, store } = await repository(input.cwd);
				const sets = store.list().map((set) => summary(root, set));
				return text(
					sets.length === 0
						? "No test set is protected."
						: sets
								.map(
									(set) =>
										`${set.name}: ${set.file}, ${set.rows} rows, scored ${set.scorings} ${set.scorings === 1 ? "time" : "times"}${set.fileChanged ? ", file changed" : ""}${set.scorerChanged ? ", scorer changed" : ""}`,
								)
								.join("\n"),
					sets,
				);
			} catch (error) {
				return failure(error);
			}
		},
	);

	server.registerTool(
		"protected_add",
		{
			description:
				"Protect a test set. Anvil keeps fingerprints of its rows, not the rows, and refuses Anvil runs whose data holds them. Give a scorer so that protected_score can score a model on it.",
			inputSchema: {
				name: z.string().describe("Name of the set, such as exam"),
				file: z
					.string()
					.describe("File of test rows: .jsonl, .json, .csv, .tsv or .txt"),
				scorer: z
					.string()
					.optional()
					.describe(
						"Shell command that prints the score. It reads the file from ANVIL_PROTECTED_FILE",
					),
				metric: z
					.string()
					.optional()
					.describe("Name of the score that the scorer prints"),
				cwd,
			},
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		async (input) => {
			try {
				if (!!input.scorer !== !!input.metric)
					throw new Error("Give scorer and metric together.");
				const { root, store } = await repository(input.cwd);
				const set = registerSet(store, {
					root,
					name: input.name,
					file: resolve(folder(input.cwd), input.file),
					scorer:
						input.scorer && input.metric
							? { command: input.scorer, metric: input.metric }
							: undefined,
				});
				return text(
					`Protected ${set.rows} ${set.rows === 1 ? "row" : "rows"} of ${set.file} as ${set.name}.`,
					set,
				);
			} catch (error) {
				return failure(error);
			}
		},
	);

	server.registerTool(
		"protected_check",
		{
			description:
				"Look for rows of protected test sets in data files. Gives file names and line numbers, never the rows.",
			inputSchema: {
				paths: z.array(z.string()).min(1).describe("Data files or folders"),
				cwd,
			},
			annotations: { readOnlyHint: true, openWorldHint: false },
		},
		async (input) => {
			try {
				const { root, store } = await repository(input.cwd);
				const reports = checkData(store, {
					root,
					paths: input.paths.map((path) => resolve(folder(input.cwd), path)),
				});
				return text(
					reports.length === 0
						? "No row of a protected test set was found."
						: `${leakText(reports)}\nA person can see the rows with \`anvil protect check\` in a terminal.`,
					reports,
				);
			} catch (error) {
				return failure(error);
			}
		},
	);

	server.registerTool(
		"protected_score",
		{
			description:
				"Score a model on a protected test set with its scorer. Returns the score only, never the scorer's output. Every scoring is counted, and each choice made by looking at it fits the result more to this set, so score once at the end.",
			inputSchema: {
				name: z.string().describe("Name of the set"),
				cwd,
				timeoutMinutes: z
					.number()
					.int()
					.min(1)
					.optional()
					.describe("Default 30"),
			},
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				openWorldHint: false,
			},
		},
		async (input, { signal }) => {
			try {
				const { root, store } = await repository(input.cwd);
				const result = await scoreSet(store, {
					root,
					name: input.name,
					by: "agent",
					timeoutMinutes: input.timeoutMinutes,
					signal,
				});
				return text(
					[`${result.metric}: ${result.score ?? "none"}`, ...result.notes].join(
						"\n",
					),
					result,
				);
			} catch (error) {
				return failure(error);
			}
		},
	);

	return server;
}

async function runAudit(
	input: {
		log: string;
		cwd?: string;
		command?: string;
		metric?: string;
		direction?: "min" | "max";
		steps?: boolean;
		repeats?: number;
		links?: string[];
		timeoutMinutes?: number;
		maxRuns?: number;
		maxMinutes?: number;
		fresh?: boolean;
	},
	{ dryRun, signal }: { dryRun: boolean; signal?: AbortSignal },
) {
	const lines: string[] = [];
	try {
		const result = await audit(
			{
				log: input.log,
				cwd: folder(input.cwd),
				command: input.command,
				metric: input.metric,
				direction: input.direction,
				question: input.steps ? "steps" : "final",
				repeats: input.repeats ?? 3,
				links: input.links ?? [],
				timeoutMinutes: input.timeoutMinutes ?? 30,
				maxRuns: input.maxRuns,
				maxMinutes: dryRun ? undefined : (input.maxMinutes ?? 20),
				yes: true,
				dryRun,
				fresh: input.fresh ?? false,
			},
			{
				print: (line) => lines.push(line),
				confirm: async () => true,
				signal,
			},
		);
		const report =
			result.status === "done" || result.status === "limit"
				? `\n\n${terminalSummary(result)}`
				: "";
		return text(`${lines.join("\n")}${report}`, {
			...result,
			report:
				result.status === "done"
					? markdownReport(result, [folder(input.cwd)])
					: null,
		});
	} catch (error) {
		if (error instanceof AuditError || error instanceof LogError)
			return failure(error);
		throw error;
	}
}

function format(value: number) {
	return `${value >= 0 ? "+" : ""}${Number(value.toPrecision(4))}`;
}
