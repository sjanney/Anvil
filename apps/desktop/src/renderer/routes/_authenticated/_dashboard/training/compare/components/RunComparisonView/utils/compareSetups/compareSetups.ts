import { compareSeeds } from "@anvil/core";
import type { RunRecord } from "../../../../../types";
import { metricDirection } from "../../../../../utils/bestRunByMetric";
import { isCloseResult } from "../../../../../utils/isCloseResult";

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
	const seeds = new Map<string, Map<number, number>>();
	for (const run of runs) {
		const value = run.artifacts.metrics?.[metric];
		if (value === undefined || !Number.isFinite(value)) continue;
		const key = setupKey(run);
		const group = groups.get(key) ?? { name: run.spec.name, values: [] };
		group.values.push(value);
		groups.set(key, group);
		if (run.spec.seed !== undefined)
			seeds.set(key, (seeds.get(key) ?? new Map()).set(run.spec.seed, value));
	}
	const setups = [...groups]
		.map(([key, { name, values }]) => {
			const sorted = values.toSorted((a, b) => sign * (a - b));
			return {
				name,
				runs: values.length,
				mean: values.reduce((sum, value) => sum + value, 0) / values.length,
				best: sorted[0] as number,
				worst: sorted.at(-1) as number,
				seedValues: [...(seeds.get(key)?.values() ?? [])],
			};
		})
		.sort((a, b) => sign * (a.mean - b.mean));
	const [first, second] = setups;
	if (!first) return null;
	if (!second) return { setups, verdict: "single" };
	const { verdict, reason } = compareSeeds(
		first.seedValues,
		second.seedValues,
		{
			direction: direction === "lower" ? "min" : "max",
			// Any of the setups could have come out first by luck.
			tries: setups.length,
		},
	);
	if (verdict === "better") return { setups, verdict };
	const overlaps = sign * (first.worst - second.best) >= 0;
	const isUnclear =
		reason !== "seeds" || overlaps || isCloseResult(first.mean, second.mean);
	return { setups, verdict: isUnclear ? "close" : "repeat" };
}
