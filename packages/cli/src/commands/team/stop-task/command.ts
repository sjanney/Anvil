import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { callingAgent, localRunClient, runOptions } from "../../run/local";

export default command({
	description: "Stop one task and its worker. The workspace stays",
	args: [positional("id").required().desc("Task ID")],
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilTeams.stopTask.mutate({
			id: args.id as string,
			...callingAgent(),
		}),
	}),
});
