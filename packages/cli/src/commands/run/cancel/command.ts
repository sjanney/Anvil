import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { callingAgent, localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "Cancel a queued or running training run",
	args: [positional("id").required().desc("Run ID")],
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) =>
		options.ssh
			? runOverSsh(options.ssh, ["cancel", args.id as string], options.dataDir)
			: {
					data: await localRunClient(options.dataDir).anvilRuns.cancel.mutate({
						id: args.id as string,
						...callingAgent(),
					}),
				},
});
