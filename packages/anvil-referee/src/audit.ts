import { readFileSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { RUN_SECONDS, readOutputMetrics } from "@anvil/core";
import { type Direction, LogError, readLoopLog } from "./formats";
import {
	addWorktree,
	bringFiles,
	checkRelativePath,
	filesGitDoesNotKeep,
	gitDirectory,
	removeWorktree,
	repositoryRoot,
	resetWorktree,
	resolveCommit,
} from "./git";
import {
	type AuditPlan,
	isCommitId,
	planAudit,
	printable,
	type Question,
} from "./plan";
import { runCommand } from "./process";
import { AuditStore, type FreshRun } from "./state";
import { type JudgedComparison, judge } from "./verdict";

const MAX_LOG_BYTES = 50 * 1024 * 1024;

export interface AuditOptions {
	log: string;
	cwd: string;
	format?: string;
	/** The shell command that prints the metric. Defaults to the one of the log's format. */
	command?: string;
	/** The name that the command prints, when it differs from the log's. */
	metric?: string;
	direction?: Direction;
	question: Question;
	repeats: number;
	/** Paths in the checkout that git does not keep and the run needs. */
	links: string[];
	timeoutMinutes: number;
	maxRuns?: number;
	maxMinutes?: number;
	yes: boolean;
	dryRun: boolean;
	fresh: boolean;
}

export interface AuditIo {
	/** Progress for a person. Not part of the result. */
	print: (line: string) => void;
	confirm: (question: string) => Promise<boolean>;
	signal?: AbortSignal;
}

export interface AuditedCommit {
	sha: string;
	commit: string;
	description: string;
	logged: number;
	fresh: number[];
	failed: number;
}

export type AuditStatus =
	| "done"
	| "dry-run"
	| "declined"
	| "stopped"
	| "limit"
	| "failed";

export interface AuditResult {
	status: AuditStatus;
	format: string;
	metric: string;
	direction: Direction;
	question: Question;
	command: string;
	repeats: number;
	runsPlanned: number;
	runsDone: number;
	commits: AuditedCommit[];
	comparisons: JudgedComparison[];
	notes: string[];
}

export class AuditError extends Error {
	constructor(
		message: string,
		readonly hint?: string,
	) {
		super(message);
	}
}

export async function audit(
	options: AuditOptions,
	io: AuditIo,
): Promise<AuditResult> {
	const logPath = resolve(options.cwd, options.log);
	const text = readLog(logPath);
	const log = readLoopLog(text, basename(logPath), options.format);
	const root = await repositoryRoot(options.cwd);
	if (!root)
		throw new AuditError(
			"This folder is not in a git repository.",
			"Run the audit in the repository of the loop.",
		);
	const command = options.command ?? log.command;
	if (!command)
		throw new AuditError(
			"Anvil does not know the command that prints the metric.",
			"Pass it with --command.",
		);
	const copies = options.command ? [] : log.copies;
	const links = options.links.map(checkRelativePath);
	const shas = new Map<string, string | null>();
	for (const { commit } of log.runs)
		if (isCommitId(commit) && !shas.has(commit))
			shas.set(commit, await resolveCommit(root, commit));
	const plan = planAudit(log, {
		question: options.question,
		direction: options.direction,
		resolve: (commit) => shas.get(commit) ?? null,
	});
	const metric = options.metric ?? log.metric;
	const store = new AuditStore(await gitDirectory(root), {
		format: log.format,
		commits: plan.commits.map(({ sha }) => sha),
		question: plan.question,
		command,
		metric,
		links,
		copies,
	});
	if (options.fresh) store.clear();
	const state = store.read();
	for (const directory of state.worktrees)
		await removeWorktree(root, directory);
	state.worktrees = [];

	const schedule = Array.from({ length: options.repeats }, (_, index) =>
		plan.commits.map(({ sha }) => ({ sha, repeat: index + 1 })),
	).flat();
	const isDone = (sha: string, repeat: number) =>
		state.runs.some((run) => run.sha === sha && run.repeat === repeat);
	const todo = schedule.filter(({ sha, repeat }) => !isDone(sha, repeat));
	const allowed =
		options.maxRuns === undefined ? todo : todo.slice(0, options.maxRuns);

	const result = (status: AuditStatus, extra: string[] = []): AuditResult =>
		summarize(plan, state.runs, {
			status,
			format: log.format,
			command,
			repeats: options.repeats,
			runsPlanned: schedule.length,
			notes: extra,
		});

	printPlan(io, plan, {
		command,
		repeats: options.repeats,
		total: schedule.length,
		done: schedule.length - todo.length,
		allowed: allowed.length,
	});
	if (options.dryRun) return result("dry-run");
	if (allowed.length === 0) return result("done");

	const loggedSeconds = log.runs
		.map(({ seconds }) => seconds)
		.filter((seconds): seconds is number => seconds !== null);
	const estimate =
		average(state.runs.map(({ seconds }) => seconds)) ?? average(loggedSeconds);
	if (!options.yes) {
		const question =
			estimate === null
				? "Start with one timed run of the baseline?"
				: `Run ${allowed.length} ${allowed.length === 1 ? "run" : "runs"}, about ${duration(estimate * allowed.length)}?`;
		if (!(await io.confirm(question))) return result("declined");
	}

	const worktrees = new Map<string, string>();
	const used = new Set<string>();
	const started = performance.now();
	let asked = estimate !== null || options.yes;
	try {
		for (const [index, { sha, repeat }] of allowed.entries()) {
			if (io.signal?.aborted) return result("stopped", [resumeNote]);
			const known = average(state.runs.map(({ seconds }) => seconds));
			const elapsed = (performance.now() - started) / 1000;
			if (
				options.maxMinutes !== undefined &&
				known !== null &&
				elapsed + known > options.maxMinutes * 60
			)
				return result("limit", [
					`Stopped at the time limit of ${options.maxMinutes} min. ${resumeNote}`,
				]);
			let directory = worktrees.get(sha);
			if (!directory) {
				directory = await addWorktree(root, sha);
				worktrees.set(sha, directory);
				state.worktrees.push(directory);
				store.write(state);
			}
			if (used.has(sha)) await resetWorktree(directory);
			used.add(sha);
			bringFiles(root, directory, { links, copies });
			const ran = await runCommand(command, {
				cwd: directory,
				env: { ...process.env, ANVIL_SEED: String(repeat) },
				timeoutMs: options.timeoutMinutes * 60_000,
				signal: io.signal,
			});
			if (ran.stopped) return result("stopped", [resumeNote]);
			const value =
				readOutputMetrics(ran.output)[metric] ??
				(metric === RUN_SECONDS && ran.exitCode === 0
					? ran.seconds
					: undefined);
			const failure: FreshRun["failure"] = ran.timedOut
				? "timeout"
				: ran.exitCode !== 0
					? "exit"
					: value === undefined
						? "no-metric"
						: null;
			state.runs.push({
				sha,
				repeat,
				seed: repeat,
				value: failure ? null : (value as number),
				seconds: ran.seconds,
				failure,
				exitCode: ran.exitCode,
			});
			store.write(state);
			io.print(
				`[${index + 1}/${allowed.length}] ${sha.slice(0, 7)} run ${repeat}: ${
					failure ? failureText(failure, ran.exitCode) : value
				} (${duration(ran.seconds)})`,
			);
			if (failure && !state.runs.some((run) => run.value !== null))
				throw new AuditError(
					firstFailure(failure, metric, ran.exitCode),
					[lastLines(ran.output), await hintForFiles(root, links)]
						.filter(Boolean)
						.join("\n\n"),
				);
			if (!asked && index === 0 && allowed.length > 1) {
				asked = true;
				const rest = allowed.length - 1;
				if (
					!(await io.confirm(
						`One run took ${duration(ran.seconds)}. Run the other ${rest}, about ${duration(ran.seconds * rest)}?`,
					))
				)
					return result("declined", [resumeNote]);
			}
		}
	} finally {
		for (const directory of worktrees.values())
			await removeWorktree(root, directory);
		state.worktrees = [];
		store.write(state);
	}
	const complete = allowed.length === todo.length;
	return result(
		complete ? "done" : "limit",
		complete
			? []
			: [`Stopped at the limit of ${options.maxRuns} runs. ${resumeNote}`],
	);
}

const resumeNote = "Run the same command again to continue where it stopped.";

function readLog(path: string) {
	try {
		if (statSync(path).size > MAX_LOG_BYTES)
			throw new AuditError("The log is larger than 50 MB.");
		return readFileSync(path, "utf8");
	} catch (error) {
		if (error instanceof AuditError) throw error;
		throw new AuditError(`Anvil cannot read the log ${basename(path)}.`);
	}
}

function printPlan(
	io: AuditIo,
	plan: AuditPlan,
	counts: {
		command: string;
		repeats: number;
		total: number;
		done: number;
		allowed: number;
	},
) {
	io.print(
		`Metric: ${plan.metric}, ${plan.direction === "min" ? "lower" : "higher"} is better${plan.directionGuessed ? " (the log does not say)" : ""}`,
	);
	io.print(`Command: ${printable(counts.command, 200)}`);
	io.print("Commits:");
	for (const commit of plan.commits)
		io.print(
			`  ${commit.sha.slice(0, 7)}  ${commit === plan.baseline ? "baseline" : "kept    "}  logged ${commit.logged}  ${printable(commit.description, 60)}`,
		);
	for (const { commit } of plan.skipped)
		io.print(`  ${commit}  not in this repository, skipped`);
	io.print(
		`Runs: ${counts.repeats} of each commit, interleaved, ${counts.total} in all${counts.done ? `, ${counts.done} already done` : ""}${counts.allowed < counts.total - counts.done ? `, ${counts.allowed} now` : ""}. Each run gets ANVIL_SEED=1, 2, ...`,
	);
}

function summarize(
	plan: AuditPlan,
	runs: readonly FreshRun[],
	{
		status,
		format,
		command,
		repeats,
		runsPlanned,
		notes,
	}: {
		status: AuditStatus;
		format: string;
		command: string;
		repeats: number;
		runsPlanned: number;
		notes: string[];
	},
): AuditResult {
	const values = (sha: string) =>
		runs.flatMap((run) =>
			run.sha === sha && run.value !== null ? [run.value] : [],
		);
	const commits = plan.commits.map((commit) => ({
		sha: commit.sha,
		commit: commit.commit,
		description: commit.description,
		logged: commit.logged,
		fresh: values(commit.sha),
		failed: runs.filter((run) => run.sha === commit.sha && run.value === null)
			.length,
	}));
	const comparisons =
		runs.length === 0
			? []
			: plan.comparisons.map((comparison) =>
					judge(comparison, values, {
						direction: plan.direction,
						tries: plan.tries,
					}),
				);
	const failed = commits.reduce((sum, { failed }) => sum + failed, 0);
	return {
		status,
		format,
		metric: plan.metric,
		direction: plan.direction,
		question: plan.question,
		command,
		repeats,
		runsPlanned,
		runsDone: runs.length,
		commits,
		comparisons,
		notes: [
			...(plan.directionGuessed
				? [
						"The log does not say whether lower is better. Anvil assumed it is. Pass --higher-is-better if not.",
					]
				: []),
			...(plan.skipped.length
				? [
						`${plan.skipped.length} kept ${plan.skipped.length === 1 ? "commit is" : "commits are"} not in this repository and ${plan.skipped.length === 1 ? "was" : "were"} skipped: ${plan.skipped.map(({ commit }) => commit).join(", ")}.`,
					]
				: []),
			...(failed
				? [
						`${failed} of ${runs.length} runs gave no value. They are left out of the verdict.`,
					]
				: []),
			...(comparisons.some(({ reason }) => reason === "same_every_seed")
				? [
						"Every run of a commit gave the same number. Use ANVIL_SEED in the script, or the audit cannot tell a real gain from luck.",
					]
				: []),
			...notes,
		],
	};
}

function average(values: readonly number[]) {
	return values.length
		? values.reduce((sum, value) => sum + value, 0) / values.length
		: null;
}

export function duration(seconds: number) {
	if (seconds < 1) return "under 1 s";
	if (seconds < 90) return `${Math.round(seconds)} s`;
	if (seconds < 90 * 60) return `${Math.round(seconds / 60)} min`;
	return `${(seconds / 3600).toFixed(1)} h`;
}

function failureText(
	failure: NonNullable<FreshRun["failure"]>,
	exitCode: number | null,
) {
	if (failure === "timeout") return "timed out";
	if (failure === "no-metric") return "no metric in the output";
	return `failed (exit ${exitCode})`;
}

function firstFailure(
	failure: NonNullable<FreshRun["failure"]>,
	metric: string,
	exitCode: number | null,
) {
	if (failure === "no-metric")
		return `The command finished, but it did not print ${metric}. Anvil reads lines such as "${metric}: 0.99" or "METRIC ${metric}=0.99". Pass --metric with the name that it prints.`;
	if (failure === "timeout")
		return "The first run did not finish in time. Raise --timeout.";
	return `The first run failed with exit code ${exitCode}, so the audit stopped.`;
}

function lastLines(output: string) {
	const lines = output
		.trimEnd()
		.split("\n")
		.slice(-15)
		.map((line) => printable(line, 200));
	return lines.length && lines.some(Boolean)
		? `Last lines of the output:\n${lines.join("\n")}`
		: "";
}

async function hintForFiles(root: string, links: readonly string[]) {
	const missing = (await filesGitDoesNotKeep(root)).filter(
		(name) => !links.includes(name),
	);
	return missing.length
		? `The temporary copy has only what git keeps. These are in your checkout but not in the copy: ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? ", ..." : ""}. If the run needs one, pass --link <path>.`
		: "";
}

export { LogError };
