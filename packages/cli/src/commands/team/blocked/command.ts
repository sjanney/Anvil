import { positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../../run/local";

export default command({
	description: "Report that a task cannot continue",
	args: [positional("id").required().desc("Task ID")],
	options: {
		dataDir: runOptions.dataDir,
		reason: string().required().desc("What stops the task"),
		needs: string().desc("The decision, access or change that you need"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilTeams.reportBlocked.mutate(
			{
				id: args.id as string,
				reason: options.reason,
				needs: options.needs,
			},
		),
	}),
});
