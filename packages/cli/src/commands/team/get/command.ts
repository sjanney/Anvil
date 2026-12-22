import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../../run/local";

export default command({
	description: "Get the tasks, workers and reports of a team",
	args: [positional("id").required().desc("Team ID")],
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilTeams.get.query({
			id: args.id as string,
		}),
	}),
});
