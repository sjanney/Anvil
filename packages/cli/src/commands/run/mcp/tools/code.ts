import { z } from "zod";
import { resolveRunTarget } from "../../target";
import { structured } from "../structured";
import { project, type RegisterTools, reads } from "../tool-input";

const MAX_PATCH = 40_000;

/** Tools for the code that a run saved. */
export const registerCodeTools: RegisterTools = (server, host) => {
	server.registerTool(
		"run_branch",
		{
			description:
				"Make a local Git branch with the code of a run, such as the winner of an experiment. It does not change the checkout and pushes nothing. `leftOut` lists new files that are not code.",
			inputSchema: { id: z.uuid().describe("Run ID") },
			annotations: { ...reads, readOnlyHint: false },
		},
		async ({ id }) =>
			structured({ ...(await host().anvilRuns.createBranch.mutate({ id })) }),
	);
	server.registerTool(
		"run_code_diff",
		{
			description: "Show how the code changed from one run to another.",
			inputSchema: {
				from: z.uuid().describe("ID of the earlier run"),
				id: z.uuid().describe("ID of the later run"),
			},
			annotations: reads,
		},
		async ({ id, from }) => {
			const { patch } = await host().anvilRuns.codeDiff.query({ id, from });
			return structured({
				/** Null when the change is too large to show. */
				patch: patch?.slice(0, MAX_PATCH) ?? null,
				truncated: patch === null || patch.length > MAX_PATCH,
			});
		},
	);
	server.registerTool(
		"run_uncommitted",
		{
			description:
				"List the uncommitted files that a run saved with its code. Without id, list what a run would save now: use it before you start a run, to check that no private file or data is saved. `saved` is null if Anvil would save no code.",
			inputSchema: {
				id: z.uuid().optional().describe("Run ID"),
				project,
			},
			annotations: reads,
		},
		async ({ id, project }) =>
			structured({
				saved: id
					? await host().anvilRuns.savedFiles.query({ id })
					: await host().anvilRuns.filesToSave.query(
							await resolveRunTarget(host(), project),
						),
			}),
	);
};
