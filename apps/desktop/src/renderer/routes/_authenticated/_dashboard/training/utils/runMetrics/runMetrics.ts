import {
	isEvaluation,
	type RunConfiguration,
	type RunMetricSample,
	type RunSpec,
	type RunStatus,
} from "@anvil/core";
import { bestRunByMetric, metricDirection } from "../bestRunByMetric";
import { runArguments } from "../runArguments";

export interface ComparableRun {
	id: string;
	projectId: string;
	spec: Pick<RunSpec, "command" | "args">;
	status: RunStatus;
	createdAt: number;
	configuration?: RunConfiguration | null;
	metrics?: Record<string, number> | null;
}

const HEADLINE_ORDER = [
	/^(eval|val|valid|validation|test|held_?out).*loss$/i,
	/(exact|contains|number|pattern)_match|accuracy|(^|_)acc$|(^|_)f1$/i,
	/loss$/i,
];

/** The one result that says how good a run is. Null when no metric has a known direction. */
export function headlineMetric(
	metrics: Record<string, number> | null | undefined,
): { key: string; value: number } | null {
	const entries = Object.entries(metrics ?? {}).filter(([, value]) =>
		Number.isFinite(value),
	);
	const found =
		HEADLINE_ORDER.map((pattern) =>
			entries.find(([key]) => pattern.test(key)),
		).find((entry) => entry !== undefined) ??
		entries.find(([key]) => metricDirection(key) !== null);
	return found ? { key: found[0], value: found[1] } : null;
}

const ACRONYMS = new Map(
	["GPU", "CPU", "VRAM", "RAM", "BLEU", "ROUGE", "F1", "LR"].map((word) => [
		word.toLowerCase(),
		word,
	]),
);
const UNITS = new Map(
	["ms", "MiB", "GiB", "MB", "GB"].map((unit) => [unit.toLowerCase(), unit]),
);

export function metricLabel(key: string): string {
	const words = key
		.split(/[_/\s]+/)
		.filter(Boolean)
		.map((word) => ACRONYMS.get(word.toLowerCase()) ?? word);
	const unit = words.length > 1 && UNITS.get(words.at(-1)?.toLowerCase() ?? "");
	const label = (unit ? words.slice(0, -1) : words).join(" ");
	const sentence = label.charAt(0).toUpperCase() + label.slice(1);
	return unit ? `${sentence} (${unit})` : sentence;
}

const COMPACT_FROM = 1_000_000;

/** Anvil's own evals write these as a share of the examples. */
const SHARE = /(exact|contains|number|pattern)_match$/i;

export function isShare(key: string) {
	return SHARE.test(key);
}

export function metricFormat(
	key: string,
	value: number,
): Intl.NumberFormatOptions {
	if (isShare(key)) return { style: "percent", maximumFractionDigits: 1 };
	return {
		maximumSignificantDigits: 4,
		notation: Math.abs(value) >= COMPACT_FROM ? "compact" : "standard",
	};
}

/** How far a run is, as its script counts it. Hugging Face's Trainer writes the second name. */
const TRAINED_TOKENS =
	/^(train\/)?(trained_tokens|num_input_tokens_seen|total_tokens)$/;

export const isTrainedTokens = (key: string) => TRAINED_TOKENS.test(key);

export function defaultMetric(keys: readonly string[]): string | undefined {
	if (keys.includes("loss")) return "loss";
	const sorted = [...keys].sort();
	return sorted.find((key) => !isTrainedTokens(key)) ?? sorted[0];
}

export function latestSample(
	samples: readonly RunMetricSample[] | undefined,
): { key: string; value: number; step: number } | null {
	const key = defaultMetric([
		...new Set((samples ?? []).flatMap(({ values }) => Object.keys(values))),
	]);
	if (!key) return null;
	const sample = samples?.findLast(({ values }) => values[key] !== undefined);
	const value = sample?.values[key];
	return sample && value !== undefined
		? { key, value, step: sample.step }
		: null;
}

function scriptName({ args }: ComparableRun["spec"]): string | null {
	const script = args.find((arg) => /\.(py|sh)$/.test(arg));
	return script?.split("/").at(-1) ?? null;
}

function comparisonGroup(run: ComparableRun, key: string): string {
	const { configuration, spec } = run;
	const settings = runArguments(spec.args);
	const script = spec.args.find((arg) => !arg.startsWith("-")) ?? spec.command;
	// An evaluation exists to compare models, so only there may the model differ.
	const model = isEvaluation(run)
		? null
		: (configuration?.model ?? settings.get("--model") ?? null);
	return JSON.stringify([
		run.projectId,
		script,
		model,
		configuration?.dataset ?? settings.get("--dataset") ?? null,
		key,
	]);
}

/** The best earlier value of a metric, from finished runs with the same script, model and data. The headline metric is the default. */
export function previousBest(
	run: ComparableRun,
	runs: readonly ComparableRun[],
	key = headlineMetric(run.metrics)?.key,
): number | null {
	const direction = key ? metricDirection(key) : null;
	if (!key || !direction) return null;
	const group = comparisonGroup(run, key);
	const values = runs.flatMap((other) => {
		const value = other.metrics?.[key];
		return other.id !== run.id &&
			other.status === "succeeded" &&
			other.createdAt < run.createdAt &&
			value !== undefined &&
			comparisonGroup(other, key) === group
			? [value]
			: [];
	});
	if (values.length === 0) return null;
	return direction === "lower" ? Math.min(...values) : Math.max(...values);
}

/**
 * The runs with the best headline result among finished runs with the same script, model and data.
 * Each maps to the name of that script, or to null for a built-in recipe.
 */
export function bestRuns(
	runs: readonly ComparableRun[],
): ReadonlyMap<string, string | null> {
	const groups = new Map<
		string,
		{ key: string; values: { runId: string; value: number }[] }
	>();
	for (const run of runs) {
		const headline = headlineMetric(run.metrics);
		if (!headline || run.status !== "succeeded") continue;
		const id = comparisonGroup(run, headline.key);
		const group = groups.get(id) ?? { key: headline.key, values: [] };
		group.values.push({ runId: run.id, value: headline.value });
		groups.set(id, group);
	}
	const scripts = new Map(runs.map(({ id, spec }) => [id, scriptName(spec)]));
	return new Map(
		[...groups.values()].flatMap(({ key, values }) => {
			const best = bestRunByMetric(key, values);
			return best ? [[best, scripts.get(best) ?? null] as const] : [];
		}),
	);
}

/** True when a finished run used the same command with another seed. */
export function hasRepeat(
	run: ComparableRun & { spec: Pick<RunSpec, "seed"> },
	runs: readonly (ComparableRun & { spec: Pick<RunSpec, "seed"> })[],
): boolean {
	const command = JSON.stringify([run.spec.command, run.spec.args]);
	return runs.some(
		(other) =>
			other.id !== run.id &&
			other.projectId === run.projectId &&
			other.status === "succeeded" &&
			(other.spec.seed ?? 0) !== (run.spec.seed ?? 0) &&
			JSON.stringify([other.spec.command, other.spec.args]) === command,
	);
}
