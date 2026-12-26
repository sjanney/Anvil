import type { RunStatus, RunStopReason } from "@anvil/core";
import { runsThatNeedYou } from "../../../utils/runsThatNeedYou";

interface GroupableRun {
	id: string;
	projectId: string;
	status: RunStatus;
	createdAt: number;
	finishedAt: number | null;
	stopReason?: RunStopReason | null;
	contactLostAt?: number | null;
	experimentId?: string | null;
	pinnedAt?: number | null;
	archivedAt?: number | null;
}

export interface RunListExperiment {
	id: string;
	projectId: string;
	goal: string;
	maxRuns: number;
	status: string;
}

export type RunListGroup<Run> =
	| { kind: "needs-you" | "pinned" | "now" | "earlier" | "sorted"; runs: Run[] }
	| { kind: "experiment"; experiment: RunListExperiment; runs: Run[] };

const isActive = ({ status }: GroupableRun) =>
	status === "running" || status === "queued" || status === "canceling";

/** Orders runs by what a person looks for: problems, current work, open experiments, then history. */
export function groupRuns<Run extends GroupableRun>(
	runs: readonly Run[],
	experiments: readonly RunListExperiment[],
	now: number,
	dismissed: readonly string[] = [],
): RunListGroup<Run>[] {
	const needsYou = runsThatNeedYou(runs, now, dismissed);
	const taken = new Set(needsYou.map(({ id }) => id));
	const pinned = runs
		.filter(({ id, pinnedAt }) => pinnedAt && !taken.has(id))
		.toSorted((a, b) => (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0));
	for (const { id } of pinned) taken.add(id);
	const members = new Map<string, Run[]>(
		experiments.map(({ id }) => [id, [] as Run[]]),
	);
	const current: Run[] = [];
	const earlier: Run[] = [];
	for (const run of runs) {
		if (taken.has(run.id)) continue;
		const experiment = run.experimentId && members.get(run.experimentId);
		if (experiment) experiment.push(run);
		else (isActive(run) ? current : earlier).push(run);
	}
	const groups = experiments.map((experiment) => ({
		kind: "experiment" as const,
		experiment,
		runs: members.get(experiment.id) ?? [],
	}));
	const isOpen = (group: (typeof groups)[number]) =>
		group.experiment.status === "active";
	return [
		{ kind: "needs-you" as const, runs: needsYou },
		{ kind: "pinned" as const, runs: pinned },
		{
			kind: "now" as const,
			runs: current.toSorted(
				(a, b) => Number(a.status === "queued") - Number(b.status === "queued"),
			),
		},
		...groups.filter(isOpen),
		{ kind: "earlier" as const, runs: earlier },
		...groups.filter((group) => !isOpen(group)),
	].filter(
		(group) =>
			group.runs.length > 0 || (group.kind === "experiment" && isOpen(group)),
	);
}
