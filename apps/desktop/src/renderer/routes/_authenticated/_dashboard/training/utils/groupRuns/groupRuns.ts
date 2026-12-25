import type { RunStatus, RunStopReason } from "@anvil/core";
import { isContactLost } from "../../../utils/runPlace";
import { unresolvedFailures } from "../../../utils/unresolvedFailures";

interface GroupableRun {
	id: string;
	projectId: string;
	status: RunStatus;
	createdAt: number;
	finishedAt: number | null;
	stopReason?: RunStopReason | null;
	contactLostAt?: number | null;
	experimentId?: string | null;
}

export interface RunListExperiment {
	id: string;
	projectId: string;
	goal: string;
	maxRuns: number;
	status: string;
}

export type RunListGroup<Run> =
	| { kind: "needs-you" | "now" | "earlier" | "sorted"; runs: Run[] }
	| { kind: "experiment"; experiment: RunListExperiment; runs: Run[] };

const isActive = ({ status }: GroupableRun) =>
	status === "running" || status === "queued" || status === "canceling";

/** Orders runs by what a person looks for: problems, current work, open experiments, then history. */
export function groupRuns<Run extends GroupableRun>(
	runs: readonly Run[],
	experiments: readonly RunListExperiment[],
	now: number,
): RunListGroup<Run>[] {
	const needsYou = [
		...runs.filter(isContactLost),
		...unresolvedFailures(runs, now),
	];
	const taken = new Set(needsYou.map(({ id }) => id));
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
