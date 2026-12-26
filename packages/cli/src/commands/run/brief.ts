import { CLIError } from "@superset/cli-framework";
import type { localRunClient } from "./local";

type Runs = ReturnType<typeof localRunClient>["anvilRuns"];
export type RunRow = Awaited<ReturnType<Runs["list"]["query"]>>[number];
export type RunDetails = Awaited<ReturnType<Runs["get"]["query"]>>;

export const RUN_STATUSES = [
	"queued",
	"running",
	"canceling",
	"succeeded",
	"failed",
	"canceled",
	"interrupted",
] as const;

const LONG_ARGUMENT = 200;
const ROW_METRICS = 6;
const CURVE_POINTS = 20;

/** The built-in recipes pass a whole script as one argument. */
export function shortenArgs<T>(value: T): T {
	if (Array.isArray(value)) return value.map(shortenArgs) as T;
	if (value === null || typeof value !== "object") return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, item]) => [
			key,
			key === "args" && Array.isArray(item)
				? item.map((argument) =>
						typeof argument === "string" && argument.length > LONG_ARGUMENT
							? `${argument.slice(0, 80)}… (${argument.length} characters)`
							: argument,
					)
				: shortenArgs(item),
		]),
	) as T;
}

/** One line of a list. Its keys are a part of the full run's keys. */
export function briefRow(run: RunRow) {
	const metrics = Object.entries(run.metrics ?? {});
	const losses = metrics.filter(([name]) => /val|eval|loss|acc/i.test(name));
	const shown = [...new Map([...losses, ...metrics])].slice(0, ROW_METRICS);
	return {
		id: run.id,
		spec: { name: run.spec.name, seed: run.spec.seed },
		status: run.status,
		stopReason: run.stopReason ?? undefined,
		projectId: run.projectId,
		experimentId: run.experimentId ?? undefined,
		createdAt: run.createdAt,
		finishedAt: run.finishedAt ?? undefined,
		tags: run.tags?.length ? run.tags : undefined,
		pinned: run.pinnedAt ? true : undefined,
		archived: run.archivedAt ? true : undefined,
		metrics: shown.length > 0 ? Object.fromEntries(shown) : undefined,
	};
}

export interface RunFilter {
	limit?: number;
	projectId?: string;
	status?: string;
	experiment?: string;
	tag?: string;
}

export async function listRuns(
	client: ReturnType<typeof localRunClient>,
	{ limit = 20, projectId, status, experiment, tag }: RunFilter,
) {
	const filtered = Boolean(projectId || status || experiment || tag);
	const runs = await client.anvilRuns.list.query({
		limit: filtered ? 5000 : limit,
	});
	return runs
		.filter(
			(run) =>
				(!projectId || run.projectId === projectId) &&
				(!status || run.status === status) &&
				(!experiment || run.experimentId === experiment) &&
				(!tag ||
					run.tags?.some((own) => own.toLowerCase() === tag.toLowerCase())),
		)
		.slice(0, limit);
}

/** Leaves out the log and the package list, which can be very long. */
export function summarize<
	T extends {
		logTail: string;
		provenance: {
			environment?: { packages: Record<string, string> } | null;
		} | null;
	},
>({ logTail: _, provenance, ...run }: T) {
	const { packages, ...environment } = provenance?.environment ?? {};
	return {
		...run,
		provenance: provenance && {
			...provenance,
			environment: packages && {
				...environment,
				packageCount: Object.keys(packages).length,
			},
		},
	};
}

/** What an agent needs to judge a run, with a thinned curve and short arguments. */
export function briefRun(run: RunDetails) {
	const { progress, ...rest } = summarize(run);
	return shortenArgs({
		...rest,
		progress: progress && {
			...progress,
			samples: thin(progress.samples),
			sampleCount: progress.samples.length,
		},
	});
}

/** Keeps the first and the last point. */
function thin<T>(points: T[]) {
	if (points.length <= CURVE_POINTS) return points;
	const step = (points.length - 1) / (CURVE_POINTS - 1);
	return Array.from(
		{ length: CURVE_POINTS },
		(_, index) => points[Math.round(index * step)] as T,
	);
}

/** Metrics side by side, and if the first run used the same code and data. */
export function compareRuns(runs: RunDetails[]) {
	const [baseline] = runs;
	const names = new Set(
		runs.flatMap(({ artifacts }) => Object.keys(artifacts.metrics ?? {})),
	);
	const data = ({ provenance }: RunDetails) =>
		provenance?.data?.length && provenance.data.every(({ hash }) => hash)
			? JSON.stringify(provenance.data.map(({ path, hash }) => [path, hash]))
			: null;
	const same = (a: unknown, b: unknown) => (a && b ? a === b : null);
	const code = ({ provenance }: RunDetails) =>
		provenance?.code ?? provenance?.tree;
	return {
		runs: runs.map((run) => ({
			id: run.id,
			name: run.spec.name,
			status: run.status,
			stopReason: run.stopReason,
			seed: run.spec.seed ?? null,
			/** Null when Anvil did not record it. */
			sameCode: baseline ? same(code(baseline), code(run)) : null,
			sameData: baseline ? same(data(baseline), data(run)) : null,
		})),
		metrics: [...names].map((metric) => ({
			metric,
			values: runs.map(({ artifacts }) => artifacts.metrics?.[metric] ?? null),
		})),
	};
}

const ENDED = new Set(["succeeded", "failed", "canceled", "interrupted"]);
const POLL_MS = 5000;

/** The host does not answer while the app restarts or updates. */
const MAX_SILENCE_MS = 2 * 60_000;

/** The host answered, so to ask again does not help. */
const isRefusal = (error: unknown) =>
	["NOT_FOUND", "BAD_REQUEST"].includes(
		(error as { data?: { code?: string } } | null)?.data?.code ?? "",
	);

/** Returns the run when it ends, or as it is when the time is over. */
export async function waitForRun<T extends { status: string }>(
	read: () => Promise<T>,
	{
		timeoutMs = Number.POSITIVE_INFINITY,
		sleep = (ms: number) => new Promise((done) => setTimeout(done, ms)),
		now = Date.now,
	}: {
		timeoutMs?: number;
		sleep?: (ms: number) => Promise<unknown>;
		now?: () => number;
	} = {},
) {
	const endsAt = now() + timeoutMs;
	let last: { run: T; at: number } | undefined;
	for (;;) {
		try {
			last = { run: await read(), at: now() };
		} catch (error) {
			if (!last || isRefusal(error) || now() - last.at >= MAX_SILENCE_MS)
				throw error;
		}
		const { run } = last;
		const ended = ENDED.has(run.status);
		const left = endsAt - now();
		if (ended || left <= 0) return { run, ended };
		await sleep(Math.min(POLL_MS, left));
	}
}

/** One JSON object on each line, with a prompt and the expected answer. */
export function parseExamples(text: string) {
	return text
		.split("\n")
		.map((line, index) => ({ line: line.trim(), number: index + 1 }))
		.filter(({ line }) => line)
		.map(({ line, number }) => {
			let row: Record<string, unknown> | null = null;
			try {
				row = JSON.parse(line);
			} catch {}
			const prompt = row?.prompt;
			const expected = row?.expected ?? row?.completion;
			if (typeof prompt !== "string" || typeof expected !== "string")
				throw new CLIError(
					`Line ${number} of the examples is not valid`,
					'Write one JSON object on each line: {"prompt": "…", "expected": "…"}',
				);
			return { prompt, expected };
		});
}
