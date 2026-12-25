import type { ExperimentResults, RunStatus, RunStopReason } from "@anvil/core";
import { LINK_PROTOCOL_SCHEME } from "@superset/shared/constants";

const MINUTE_MS = 60_000;
/** Opens the page of a run, or of an experiment, in Anvil. */
const link = (path: string) => `${LINK_PROTOCOL_SCHEME}://training/${path}`;

export interface ReportRun {
	id: string;
	name: string;
	seed: number | null;
	status: RunStatus;
	stopReason: RunStopReason | null;
	value: number | null;
	hypothesis: string | null;
	conclusion: string | null;
	activeMs: number;
	usdPerHour: number | null;
}

export interface ReportInput {
	id: string;
	goal: string;
	metric: string;
	direction: "min" | "max";
	target: number | null;
	maxRuns: number;
	maxMinutes: number;
	status: "active" | "achieved" | "finished" | "stopped";
	conclusion: string | null;
	createdAt: number;
	finishedAt: number | null;
	results: ExperimentResults;
	runs: ReportRun[];
	/** The saved test set that scores each run. */
	testSet?: string | null;
	/** Evaluations that only gave a run its score. Their time and money count. */
	evaluations?: Pick<ReportRun, "activeMs" | "usdPerHour">[];
	budget?: { runsLeft: number };
	/** Since when nothing runs and its agent is idle. */
	stalledAt: number | null;
}

/**
 * One page about an experiment: the result and how sure it is, everything that
 * was tried, the time and money it took, and what to try next. Each number
 * links to its run.
 */
export function experimentReport(input: ReportInput, now = Date.now()) {
	const { results, runs, metric, direction } = input;
	const names = new Map(runs.map((run) => [run.id, run.name]));
	const values = new Map(runs.map((run) => [run.id, run.value]));
	const setupName = (runIds: readonly string[]) =>
		names.get(runIds[0] ?? "") ?? "a setup";
	const setupLink = (runIds: readonly string[]) =>
		`[${plain(setupName(runIds))}](${link(runIds[0] ?? "")})`;
	const valueLinks = (runIds: readonly string[]) =>
		runIds
			.flatMap((id) => {
				const value = values.get(id);
				return value === null || value === undefined
					? []
					: [`[${format(value)}](${link(id)})`];
			})
			.join(", ");
	const { best, baseline } = results;
	const isStart = !!best && !!baseline && best.runIds[0] === baseline.runIds[0];
	const better = direction === "min" ? "lower" : "higher";
	const failed = runs.filter((run) =>
		["failed", "canceled"].includes(run.status),
	);

	const headline = !best
		? `No run reported ${metric} yet.`
		: isStart || !baseline
			? "Nothing beat the start."
			: results.verdict === "better"
				? `${setupName(best.runIds)} beat the start, and the gain holds up.`
				: "Nothing is proven to beat the start yet.";

	const sure = (() => {
		if (!best || !baseline || isStart)
			return results.candidates.length > 1
				? `${results.candidates.length - 1} other ${plural(results.candidates.length - 1, "setup")} did not beat it on average.`
				: "Only one setup finished, so there is nothing to compare yet.";
		const difference = results.difference
			? ` The difference is ${signed(results.difference.value)} (likely ${signed(results.difference.low)} to ${signed(results.difference.high)}).`
			: "";
		const tries = results.candidates.length - 1;
		const fair = ` Anvil compared the mean of each seed with Welch's t-test, and made the bar higher for the ${tries} ${plural(tries, "setup")} tried.`;
		if (results.verdict === "better") return `It holds up.${difference}${fair}`;
		if (results.reason === "same_every_seed")
			return `Not proven: every seed gave the same number, so luck cannot be measured.${difference}`;
		if (results.reason === "seeds")
			return `Not proven: it needs at least 2 seeds of each setup.${difference}`;
		return results.seedsNeeded
			? `Not proven: it needs about ${results.seedsNeeded} seeds of each.${difference}${fair}`
			: `Not proven: the difference is too small to show with 10 seeds.${difference}${fair}`;
	})();

	const spent = [...runs, ...(input.evaluations ?? [])];
	const usedMs = spent.reduce((sum, run) => sum + run.activeMs, 0);
	const usedRuns = input.budget
		? input.maxRuns - input.budget.runsLeft
		: runs.filter((run) => run.status !== "queued").length;
	const usd = spent.reduce(
		(sum, run) => sum + ((run.usdPerHour ?? 0) * run.activeMs) / 3_600_000,
		0,
	);
	const next = nextSteps(input, { isStart, failed, usedMs, usedRuns, now });

	const lines = [
		`# ${plain(input.goal)}`,
		"",
		`[Experiment](${link(`experiments/${input.id}`)}) · ${statusText(input.status)} · ${metric}, ${better} is better${input.target === null ? "" : ` · target ${format(input.target)}`}${input.testSet ? ` · scored with the test set ${input.testSet}` : ""}`,
		"",
		`**${headline}**`,
		"",
		...(best
			? [
					`- Best: ${setupLink(best.runIds)}, mean ${format(best.mean)}, from ${format(direction === "min" ? best.best : best.worst)} to ${format(direction === "min" ? best.worst : best.best)} over ${best.runIds.length} ${plural(best.runIds.length, "run")}: ${valueLinks(best.runIds)}.`,
					...(baseline && !isStart
						? [
								`- Start: ${setupLink(baseline.runIds)}, mean ${format(baseline.mean)} over ${baseline.runIds.length} ${plural(baseline.runIds.length, "run")}: ${valueLinks(baseline.runIds)}.`,
							]
						: []),
					...(input.target === null
						? []
						: [
								`- Target ${format(input.target)}: ${results.targetMet ? "met by at least one setup on every seed" : "not met"}.`,
							]),
				]
			: []),
		"",
		"## How sure",
		"",
		sure,
		"",
		"## Everything tried",
		"",
		...(results.candidates.length > 0
			? [
					`| Setup | Seeds | Mean | ${metric} of each run |`,
					"| --- | --- | --- | --- |",
					...results.candidates.map(
						(candidate) =>
							`| ${setupLink(candidate.runIds)}${candidate.runIds[0] === baseline?.runIds[0] ? " (start)" : ""} | ${candidate.seeds} | ${format(candidate.mean)} | ${valueLinks(candidate.runIds)} |`,
					),
					"",
				]
			: []),
		"| Run | Seed | Result | Why it was tried | What it showed |",
		"| --- | --- | --- | --- | --- |",
		...runs.map(
			(run) =>
				`| [${plain(run.name)}](${link(run.id)}) | ${run.seed ?? ""} | ${run.value === null ? runStatusText(run) : `[${format(run.value)}](${link(run.id)})`} | ${cell(run.hypothesis)} | ${cell(run.conclusion)} |`,
		),
		"",
		"## Time and budget",
		"",
		`- Runs: ${usedRuns} of ${input.maxRuns}. Training time: ${minutes(usedMs)} of ${input.maxMinutes} min.`,
		`- ${usd > 0 ? `Rented GPUs: about $${usd.toFixed(2)}.` : "No run cost money."}`,
		`- Started ${date(input.createdAt)}${input.finishedAt ? `, ended ${date(input.finishedAt)}` : ", still active"}.`,
		"",
		"## What next",
		"",
		...next.map((step) => `- ${step}`),
		...(input.conclusion
			? ["", "## The agent's conclusion", "", quote(input.conclusion)]
			: []),
		"",
	];
	return lines.join("\n");
}

function nextSteps(
	input: ReportInput,
	{
		isStart,
		failed,
		usedMs,
		usedRuns,
		now,
	}: {
		isStart: boolean;
		failed: ReportRun[];
		usedMs: number;
		usedRuns: number;
		now: number;
	},
) {
	const { results } = input;
	const best = results.best;
	const name = best
		? (input.runs.find(({ id }) => id === best.runIds[0])?.name ??
			"the best setup")
		: "";
	const steps: string[] = [];
	if (input.status === "active" && input.stalledAt !== null)
		steps.push(
			`Nothing has run for ${minutes(now - input.stalledAt)} min. Continue the experiment, or finish it.`,
		);
	if (!best)
		steps.push(
			input.testSet
				? `Score a checkpoint of each run with the test set ${input.testSet}.`
				: `Check that the runs print ${input.metric}. Anvil reads it from metrics.json, a line such as \`${input.metric}: 0.5\`, or the chart.`,
		);
	else if (isStart || !results.baseline)
		steps.push(
			results.candidates.length > 1
				? "Keep the start. Try a different kind of change: the ones tried here did not beat it."
				: "Try a change against the start, with 2 or more seeds of each.",
		);
	else if (results.verdict === "better")
		steps.push(
			results.targetMet || input.target === null
				? `Score ${name} once on a protected test set before you rely on it.`
				: `Try changes on top of ${name}: it holds up, but the target is not met.`,
		);
	else if (results.seedsNeeded)
		steps.push(
			`Run more seeds of ${name} and of the start, about ${results.seedsNeeded} of each, before you decide.`,
		);
	else
		steps.push(
			`Treat ${name} as no better than the start, or try a bigger change.`,
		);
	if (failed.length > 0)
		steps.push(
			`${failed.length} ${plural(failed.length, "run")} did not finish: ${failed
				.map((run) => `[${plain(run.name)}](${link(run.id)})`)
				.join(", ")}. Read ${failed.length === 1 ? "its log" : "their logs"}.`,
		);
	if (input.status === "active") {
		const runsLeft = Math.max(0, input.maxRuns - usedRuns);
		const minutesLeft = Math.max(
			0,
			input.maxMinutes - Math.ceil(usedMs / MINUTE_MS),
		);
		steps.push(
			`The budget has ${runsLeft} ${plural(runsLeft, "run")} and ${minutesLeft} min left.`,
		);
	}
	return steps;
}

function statusText(status: ReportInput["status"]) {
	return {
		active: "still active",
		achieved: "target met",
		finished: "finished",
		stopped: "stopped",
	}[status];
}

function runStatusText({ status, stopReason }: ReportRun) {
	const reason = stopReason
		? {
				time_limit: "time limit",
				stalled: "stalled",
				diverged: "diverged",
				disk_low: "disk full",
				budget: "budget used",
			}[stopReason]
		: null;
	return reason ? `${status}: ${reason}` : status;
}

const format = (value: number) => String(Number(value.toPrecision(4)));
const signed = (value: number) => `${value >= 0 ? "+" : ""}${format(value)}`;
const plural = (count: number, word: string) =>
	count === 1 ? word : `${word}s`;
const minutes = (ms: number) => Math.ceil(ms / MINUTE_MS);
const date = (time: number) =>
	`${new Date(time).toISOString().slice(0, 16).replace("T", " ")} UTC`;
/** Text in a table cell, on one line. */
const cell = (text: string | null) =>
	text
		? plain(text)
				.replace(/\s*\n\s*/g, " ")
				.replaceAll("|", "\\|")
		: "";
const plain = (text: string) => text.replace(/([[\]\\*_`<>])/g, "\\$1");
const quote = (text: string) =>
	text
		.split("\n")
		.map((line) => `> ${line}`)
		.join("\n");
