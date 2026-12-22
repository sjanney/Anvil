import { positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../../run/local";

export default command({
	description: "Close a team with a conclusion",
	args: [positional("id").required().desc("Team ID")],
	options: {
		dataDir: runOptions.dataDir,
		conclusion: string().required().desc("What the team produced"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilTeams.finish.mutate({
			id: args.id as string,
			conclusion: options.conclusion,
		}),
	}),
});
