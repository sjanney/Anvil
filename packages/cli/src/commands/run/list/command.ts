import { table } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "List recent training runs",
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) =>
		options.ssh
			? runOverSsh(options.ssh, ["list"], options.dataDir)
			: localRunClient(options.dataDir).anvilRuns.list.query(),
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
