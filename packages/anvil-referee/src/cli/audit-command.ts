import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import {
	boolean,
	CLIError,
	type CommandConfig,
	createCommand,
	number,
	positional,
	string,
} from "@superset/cli-framework/runtime";
import { AuditError, audit } from "../audit";
import { LogError } from "../formats";
import { htmlReport, markdownReport, terminalSummary } from "../report";

async function ask(question: string, signal: AbortSignal) {
	if (!process.stdin.isTTY)
		throw new CLIError(
			"The audit runs code from the repository, and there is no terminal to ask.",
			"Check the plan with --dry-run, then pass --yes.",
		);
	const prompt = createInterface({
		input: process.stdin,
		output: process.stderr,
	});
	// In raw mode, Ctrl+C reaches readline and not the process.
	prompt.on("SIGINT", () => process.kill(process.pid, "SIGINT"));
	try {
		const answer = await prompt.question(`${question} [y/N] `, { signal });
		return /^y(es)?$/i.test(answer.trim());
	} finally {
		prompt.close();
	}
}

/** Shared by `anvil audit` and `npx anvil-referee audit`. */
export const auditCommand = createCommand<Record<string, never>>()({
	description: "Rerun the kept results of an agent loop, and say which hold up",
	args: [
		positional("log")
			.required()
			.desc(
				"results.tsv of autoresearch, or .auto/log.jsonl of pi-autoresearch",
			),
	],
	options: {
		command: string().desc(
			"Shell command that prints the metric. Default: the loop's own (uv run train.py, or bash .auto/measure.sh)",
		),
		metric: string().desc("Name that the command prints, if not the log's"),
		higherIsBetter: boolean().desc("Higher values are better"),
		lowerIsBetter: boolean().desc("Lower values are better"),
		steps: boolean().desc(
			"Check each kept change against the one before it, not only the final result against the baseline",
		),
		repeats: number()
			.int()
			.min(2)
			.max(50)
			.default(3)
			.desc("Runs of each commit"),
		link: string()
			.variadic()
			.desc(
				"A path that git ignores and the run needs, such as data. Linked into each copy",
			),
		timeout: number().int().min(1).default(30).desc("Most minutes for one run"),
		maxRuns: number().int().min(1).desc("Most runs now. Run again to continue"),
		maxMinutes: number()
			.int()
			.min(1)
			.desc("Most minutes now. Run again to continue"),
		report: string().desc("Write a report to share: a .md or .html file"),
		format: string().desc("Format of the log, if Anvil cannot tell"),
		yes: boolean().desc("Do not ask before running code"),
		dryRun: boolean().desc("Show the plan and run nothing"),
		fresh: boolean().desc(
			"Forget the runs of an earlier audit of the same log",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options, signal }) => {
		if (options.higherIsBetter && options.lowerIsBetter)
			throw new CLIError(
				"Pass --higher-is-better or --lower-is-better, not both.",
			);
		const cwd = process.cwd();
		try {
			const result = await audit(
				{
					log: args.log as string,
					cwd,
					format: options.format,
					command: options.command,
					metric: options.metric,
					direction: options.higherIsBetter
						? "max"
						: options.lowerIsBetter
							? "min"
							: undefined,
					question: options.steps ? "steps" : "final",
					repeats: options.repeats ?? 3,
					links: options.link ?? [],
					timeoutMinutes: options.timeout ?? 30,
					maxRuns: options.maxRuns,
					maxMinutes: options.maxMinutes,
					yes: options.yes ?? false,
					dryRun: options.dryRun ?? false,
					fresh: options.fresh ?? false,
				},
				{
					print: (line) => process.stderr.write(`${line}\n`),
					confirm: (question) => ask(question, signal),
					signal,
				},
			);
			if (options.report) {
				const file = resolve(cwd, options.report);
				writeFileSync(
					file,
					file.endsWith(".html")
						? htmlReport(result, [cwd])
						: markdownReport(result, [cwd]),
				);
			}
			if (result.status === "stopped") process.exitCode = 130;
			return {
				data: result,
				message:
					result.status === "dry-run"
						? "Nothing was run."
						: result.status === "declined"
							? "Nothing more was run."
							: terminalSummary(result),
			};
		} catch (error) {
			if (signal.aborted) throw new CLIError("Stopped. Nothing more was run.");
			if (error instanceof AuditError || error instanceof LogError)
				throw new CLIError(
					error.message,
					error instanceof AuditError ? error.hint : undefined,
				);
			throw error;
		}
	},
}) as unknown as CommandConfig;
