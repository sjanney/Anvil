import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "Show a run and its artifacts",
	args: [positional("id").required().desc("Run ID")],
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) =>
		options.ssh
			? runOverSsh(options.ssh, ["get", args.id as string], options.dataDir)
			: {
					data: await localRunClient(options.dataDir).anvilRuns.get.query({
						id: args.id as string,
					}),
				},
});
