import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { callingAgent, localRunClient, runOptions } from "../../run/local";

export default command({
	description: "Stop a team and its workers. The workspaces stay",
	args: [positional("id").required().desc("Team ID")],
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilTeams.stop.mutate({
			id: args.id as string,
			...callingAgent(),
		}),
	}),
});
