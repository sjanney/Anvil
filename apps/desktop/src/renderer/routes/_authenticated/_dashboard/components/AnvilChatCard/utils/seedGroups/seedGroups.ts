import type { ExperimentCandidate, ExperimentResults } from "@anvil/core";

export interface SeedGroup {
	name: string;
	candidate: ExperimentCandidate;
	values: { runId: string; seed: number | null; value: number }[];
}

/** The setups of an experiment with the result of each seed, best first. */
export function seedGroups(
	{ candidates }: ExperimentResults,
	runs: readonly {
		id: string;
		name: string;
		seed: number | null;
		value: number | null;
	}[],
): SeedGroup[] {
	const byId = new Map(runs.map((run) => [run.id, run]));
	const seen = new Map<string, number>();
	return candidates.map((candidate) => {
		const members = candidate.runIds.flatMap((id) => byId.get(id) ?? []);
		const base = members[0]?.name ?? "";
		const count = (seen.get(base) ?? 0) + 1;
		seen.set(base, count);
		return {
			name: count > 1 ? `${base} (${count})` : base,
			candidate,
			values: members.flatMap(({ id, seed, value }) =>
				value === null ? [] : [{ runId: id, seed, value }],
			),
		};
	});
}
