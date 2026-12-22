import { positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../../run/local";

export default command({
	description: "Send a worker an answer or a correction",
	args: [positional("id").required().desc("Task ID")],
	options: {
		dataDir: runOptions.dataDir,
		message: string().required().desc("What the worker must do now"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilTeams.continueTask.mutate({
			id: args.id as string,
			message: options.message,
		}),
	}),
});
