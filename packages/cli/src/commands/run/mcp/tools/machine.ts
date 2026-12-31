import { z } from "zod";
import { readPlaces } from "../../local";
import { structured } from "../structured";
import { type RegisterTools, reads, writes } from "../tool-input";

/** Tools that read what this machine and the paid places can do. */
export const registerMachineTools: RegisterTools = (server, host) => {
	server.registerTool(
		"compute_status",
		{
			description:
				"Read local Python, disk space, CUDA GPUs, the training queue, and the limits that the user set for this machine.",
			inputSchema: {},
			annotations: reads,
		},
		async () => structured({ compute: await host().anvilRuns.compute.query() }),
	);
	server.registerTool(
		"places_list",
		{
			description:
				"List where runs can train: the user's own machines (free) and the GPUs of paid providers with their price per hour, and the spending limits. Paid places need run_propose.",
			inputSchema: {},
			annotations: reads,
		},
		async () => structured({ places: await readPlaces(host()) }),
	);
	server.registerTool(
		"training_setup",
		{
			description:
				"Read if this machine has the Python packages for run_fine_tune, or install them in a Python that belongs to Anvil. The user's own Python does not change. The install downloads several GB, so ask the user before you use action start. It goes on in the background: read the status again later.",
			inputSchema: {
				action: z.enum(["status", "start", "cancel"]).default("status"),
			},
			annotations: { ...writes, openWorldHint: true },
		},
		async ({ action }) => {
			const { anvilRuns } = host();
			if (action === "start") await anvilRuns.startTrainingSetup.mutate();
			if (action === "cancel") await anvilRuns.cancelTrainingSetup.mutate();
			return structured({ setup: await anvilRuns.trainingSetup.query() });
		},
	);
	server.registerTool(
		"projects_list",
		{
			description: "List the projects in Anvil on this machine.",
			inputSchema: {},
			annotations: reads,
		},
		async () => {
			const projects = await host().project.list.query();
			return structured({
				projects: projects.map(({ id, name, repoPath }) => ({
					id,
					name,
					repoPath,
				})),
			});
		},
	);
};
