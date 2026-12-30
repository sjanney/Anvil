import {
	boolean,
	CLIError,
	number,
	string,
	table,
} from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { briefRow, listRuns, RUN_STATUSES } from "../brief";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description: "List recent training runs",
	options: {
		...runOptions,
		limit: number().int().min(1).max(5000).desc("Most runs to list"),
		project: string().desc("Only runs of this project: name, path, or ID"),
		status: string().desc(
			`Only runs with this status: ${RUN_STATUSES.join(", ")}`,
		),
		experiment: string().desc("Only runs of this experiment ID"),
		tag: string().desc("Only runs with this tag"),
		full: boolean().desc("Give everything that Anvil knows about each run"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		const { ssh, dataDir, limit = 100, project, full, ...filter } = options;
		if (filter.status && !RUN_STATUSES.some((name) => name === filter.status))
			throw new CLIError(
				`Unknown status: ${filter.status}`,
				`Use one of: ${RUN_STATUSES.join(", ")}`,
			);
		if (ssh)
			return runOverSsh(
				ssh,
				[
					"list",
					...toFlags({ ...filter, limit: options.limit, project, full }),
				],
				dataDir,
			);
		const client = localRunClient(dataDir);
		const projectId =
			project &&
			(await resolveRunTarget(client, project, { addFolder: false })).projectId;
		const runs = await listRuns(client, { ...filter, limit, projectId });
		return full ? runs : runs.map(briefRow);
	},
	display: (data) =>
		table(
			(data as { id: string; spec: { name: string }; status: string }[]).map(
				(run) => ({
					id: run.id,
					name: run.spec.name,
					status: run.status,
				}),
			),
			["id", "name", "status"],
			["RUN ID", "NAME", "STATUS"],
		),
});
