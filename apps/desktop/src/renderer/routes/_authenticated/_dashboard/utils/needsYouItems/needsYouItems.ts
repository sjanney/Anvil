import type { AppRouter } from "@superset/host-service";
import type { inferRouterOutputs } from "@trpc/server";

type Outputs = inferRouterOutputs<AppRouter>;
type Team = Outputs["anvilTeams"]["list"][number];
type WaitingTask = Team["waitingTasks"][number];

export type NeedsYouItem = {
	/** Another problem of the same thing has another key. */
	key: string;
	title: string;
	projectId: string;
	canDismiss: boolean;
} & (
	| { kind: "proposal"; proposalId: string }
	| { kind: "experiment"; experimentId: string }
	| { kind: "task"; teamId: string; task: WaitingTask }
);

/** What waits for a person, apart from runs. An item goes when it is solved. */
export function needsYouItems({
	proposals,
	experiments,
	teams,
	dismissed = [],
}: {
	proposals: readonly {
		id: string;
		projectId: string;
		spec: { name: string };
	}[];
	experiments: readonly {
		id: string;
		projectId: string;
		goal: string;
		status: string;
		stalledAt?: number | null;
	}[];
	teams: readonly (Pick<Team, "id" | "projectId"> & {
		waitingTasks?: WaitingTask[];
	})[];
	dismissed?: readonly string[];
}): NeedsYouItem[] {
	const items: NeedsYouItem[] = [
		...proposals.map(({ id, projectId, spec }) => ({
			kind: "proposal" as const,
			key: id,
			proposalId: id,
			projectId,
			title: spec.name,
			canDismiss: false,
		})),
		...teams.flatMap(({ id, projectId, waitingTasks = [] }) =>
			waitingTasks.map((task) => ({
				kind: "task" as const,
				key: `${task.id}:${task.status}:${task.startedAt}`,
				teamId: id,
				task,
				projectId,
				title: task.title,
				canDismiss: true,
			})),
		),
		...experiments
			.filter(({ status, stalledAt }) => status === "active" && stalledAt)
			.map(({ id, projectId, goal, stalledAt }) => ({
				kind: "experiment" as const,
				key: `${id}:${stalledAt}`,
				experimentId: id,
				projectId,
				title: goal,
				canDismiss: true,
			})),
	];
	return items.filter(
		({ key, canDismiss }) => !canDismiss || !dismissed.includes(key),
	);
}
