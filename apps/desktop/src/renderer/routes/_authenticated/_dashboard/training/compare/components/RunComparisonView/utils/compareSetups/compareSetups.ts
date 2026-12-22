import type { RunRecord } from "../../../../../types";
import { metricDirection } from "../../../../../utils/bestRunByMetric";

/** One setup is every run that differs only in its seed. */
export interface ComparedSetup {
	name: string;
	runs: number;
	mean: number;
	best: number;
	worst: number;
}

export interface SetupComparison {
	setups: ComparedSetup[];
	/** "repeat" means that one run of each setup is not enough to be sure. */
	verdict: "single" | "better" | "repeat" | "close";
}

/** A difference this small, as a share of the best value, can come from the seed alone. */
const CLOSE_SHARE = 0.01;

const setupKey = ({ spec, configuration, provenance }: RunRecord) =>
	JSON.stringify([
		spec.command,
		spec.args,
		configuration?.model ?? null,
		configuration?.dataset ?? null,
		provenance?.code ?? provenance?.tree ?? null,
	]);

export function compareSetups(
	runs: readonly RunRecord[],
	metric: string,
): SetupComparison | null {
	const direction = metricDirection(metric);
	if (!direction) return null;
	const sign = direction === "lower" ? 1 : -1;
	const groups = new Map<string, { name: string; values: number[] }>();
	for (const run of runs) {
		const value = run.artifacts.metrics?.[metric];
		if (value === undefined || !Number.isFinite(value)) continue;
		const key = setupKey(run);
		const group = groups.get(key) ?? { name: run.spec.name, values: [] };
		group.values.push(value);
		groups.set(key, group);
	}
	const setups = [...groups.values()]
		.map(({ name, values }) => {
			const sorted = values.toSorted((a, b) => sign * (a - b));
			return {
				name,
				runs: values.length,
				mean: values.reduce((sum, value) => sum + value, 0) / values.length,
				best: sorted[0] as number,
				worst: sorted.at(-1) as number,
			};
		})
		.sort((a, b) => sign * (a.mean - b.mean));
	const [first, second] = setups;
	if (!first) return null;
	if (!second) return { setups, verdict: "single" };
	const overlaps = sign * (first.worst - second.best) >= 0;
	const isSmall =
		Math.abs(first.mean - second.mean) <= Math.abs(first.mean) * CLOSE_SHARE;
	if (overlaps || isSmall) return { setups, verdict: "close" };
	const isRepeated = first.runs > 1 && second.runs > 1;
	return { setups, verdict: isRepeated ? "better" : "repeat" };
}
