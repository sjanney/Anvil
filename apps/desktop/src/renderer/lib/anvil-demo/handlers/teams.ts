import type {
	TeamDetails,
	TeamSummary,
	TeamTask,
} from "renderer/routes/_authenticated/_dashboard/training/teams/types";
import type { DemoHandlers, DemoHost, HostClient } from "./handler";

function summary({ tasks, lead: _, ...team }: TeamDetails): TeamSummary {
	const count = (...statuses: TeamTask["status"][]) =>
		tasks.filter(({ status }) => statuses.includes(status)).length;
	return {
		...team,
		tasks: tasks.length,
		done: count("done"),
		running: count("starting", "running"),
		needsAnswer: count("blocked", "failed"),
		waitingTasks:
			team.status === "active"
				? tasks.filter(({ status }) => status === "blocked")
				: [],
	};
}

const changeTeams = (
	{ update }: DemoHost,
	change: (team: TeamDetails) => TeamDetails,
) => {
	update((demo) => ({ ...demo, teams: demo.teams.map(change) }));
	return null;
};

const cancelTask = (task: TeamTask): TeamTask =>
	task.status === "done" ||
	task.status === "failed" ||
	task.status === "canceled"
		? task
		: {
				...task,
				status: "canceled",
				waitReason: null,
				finishedAt: Date.now(),
			};

const changeTask = (
	host: DemoHost,
	id: string,
	change: (task: TeamTask) => TeamTask,
) =>
	changeTeams(host, (team) => ({
		...team,
		tasks: team.tasks.map((task) => (task.id === id ? change(task) : task)),
	}));

export const teamHandlers: DemoHandlers<HostClient["anvilTeams"]> = {
	list: (_, { demo }) => demo.teams.map(summary),
	get: ({ id }, { demo }) => demo.teams.find((team) => team.id === id) ?? null,
	continueTask: ({ id }, host) =>
		changeTask(host, id, (task) => ({
			...task,
			status: "running",
			workerState: "working",
			reason: null,
		})),
	stopTask: ({ id }, host) => changeTask(host, id, cancelTask),
	stop: ({ id }, host) =>
		changeTeams(host, (team) =>
			team.id === id
				? {
						...team,
						status: "stopped",
						finishedAt: Date.now(),
						tasks: team.tasks.map(cancelTask),
					}
				: team,
		),
};
