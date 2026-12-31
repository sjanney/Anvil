import {
	DEMO_PROJECTS,
	DEMO_WORKSPACE_ID,
	DEMO_WORKSPACE_NAME,
} from "../fixtures";
import { checkpointHandlers } from "./checkpoints";
import { codeHandlers } from "./code";
import { evaluationHandlers } from "./evaluation";
import { experimentHandlers } from "./experiments";
import type { DemoHandlers, DemoHost, HostClient } from "./handler";
import { hubHandlers } from "./hub";
import { launchHandlers } from "./launch";
import { machineHandlers } from "./machine";
import { placeHandlers } from "./places";
import { playgroundHandlers } from "./playground";
import { recordHandlers } from "./records";
import { resultHandlers } from "./results";
import { teamHandlers } from "./teams";

/** The files have the names of the procedure files in the host service. */
const handlers: DemoHandlers<HostClient> = {
	workspace: {
		get: () => ({
			id: DEMO_WORKSPACE_ID,
			name: DEMO_WORKSPACE_NAME,
			projectId: null,
			worktreePath: "",
		}),
	},
	project: {
		list: () => [...DEMO_PROJECTS].map(([id, name]) => ({ id, name })),
	},
	anvilRuns: {
		...hubHandlers,
		...launchHandlers,
		...evaluationHandlers,
		...playgroundHandlers,
		...recordHandlers,
		...checkpointHandlers,
		...codeHandlers,
		...resultHandlers,
		...machineHandlers,
		...experimentHandlers,
	},
	anvilPlaces: placeHandlers,
	anvilTeams: teamHandlers,
};

type Handler = (input: unknown, host: DemoHost) => unknown;

/** The value at a path as `anvilRuns.experiments.list`, from the names in the tables only. */
const find = (path: string) =>
	path
		.split(".")
		.reduce<unknown>(
			(table, name) =>
				table && Object.hasOwn(table, name)
					? table[name as keyof typeof table]
					: undefined,
			handlers,
		);

export function respond(path: string, input: unknown, host: DemoHost) {
	const handler = find(path);
	if (typeof handler !== "function")
		throw new Error(`Unsupported demo operation: ${path}`);
	return (handler as Handler)(input, host);
}
