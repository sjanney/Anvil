import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tinyTextModelSpec } from "@anvil/core";
import { resolveAppHomeDir } from "@superset/agent-setup/paths";
import { boolean, CLIError, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runLinks } from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description: "Train a small CPU text model from scratch",
	options: {
		project: string().desc(
			"Project name, ID, or path. Defaults to Anvil’s starter project.",
		),
		name: string().desc("Name for the training run"),
		review: boolean().desc("Ask for approval in Anvil before the run starts"),
		dataDir: string().desc(
			"Anvil local data directory used by the desktop launcher",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		const client = localRunClient(options.dataDir);
		const compute = await client.anvilRuns.compute.query();
		if (!compute.python)
			throw new CLIError(
				"Python 3 is required",
				"Open Compute in Anvil to select a Python 3 interpreter",
			);
		const spec = tinyTextModelSpec(
			options.name ?? "Tiny text model",
			compute.interpreter ?? undefined,
		);
		const parentDir = join(resolveAppHomeDir(), "training");
		const name = "anvil-starter";
		const repoPath = join(parentDir, name);
		let project = options.project;
		if (!project) {
			const existing = (await client.project.list.query()).find(
				(row) => row.repoPath === repoPath,
			);
			if (existing) project = existing.id;
			else {
				await mkdir(parentDir, { recursive: true });
				try {
					const created = await client.project.create.mutate({
						name,
						mode: { kind: "empty", parentDir },
					});
					project = created.projectId;
				} catch (error) {
					const concurrent = (await client.project.list.query()).find(
						(row) => row.repoPath === repoPath,
					);
					if (!concurrent) throw error;
					project = concurrent.id;
				}
			}
		}
		const target = await resolveRunTarget(client, project);
		if (!options.review) {
			const data = await client.anvilRuns.launch.mutate({
				...target,
				spec,
				...runLinks({}),
			});
			return {
				data,
				message: data ? `${data.id} (${data.status})` : undefined,
			};
		}
		const data = await client.anvilRuns.propose.mutate({ ...target, spec });
		return { data, message: `anvilProposalId=${data.id}` };
	},
});
