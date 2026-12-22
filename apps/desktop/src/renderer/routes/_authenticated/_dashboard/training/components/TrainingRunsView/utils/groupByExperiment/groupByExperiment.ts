import type { TrainingRunRow } from "../../types";

export interface RunGroup {
	experimentId: string | null;
	goal: string | null;
	runs: TrainingRunRow[];
}

/** Puts the runs of one experiment together, at the place of its newest run. */
export function groupByExperiment(
	runs: readonly TrainingRunRow[],
	goals: ReadonlyMap<string, string>,
): RunGroup[] {
	const groups: RunGroup[] = [];
	const byExperiment = new Map<string, RunGroup>();
	for (const run of runs) {
		const goal = run.experimentId ? goals.get(run.experimentId) : undefined;
		if (!run.experimentId || goal === undefined) {
			const last = groups.at(-1);
			if (last?.experimentId === null) last.runs.push(run);
			else groups.push({ experimentId: null, goal: null, runs: [run] });
			continue;
		}
		const existing = byExperiment.get(run.experimentId);
		if (existing) {
			existing.runs.push(run);
			continue;
		}
		const group = { experimentId: run.experimentId, goal, runs: [run] };
		byExperiment.set(run.experimentId, group);
		groups.push(group);
	}
	return groups;
}
