import { positional, string } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { callingAgent, localRunClient, runOptions } from "../../local";

export default command({
	description: "Close an experiment with a conclusion",
	args: [positional("id").required().desc("Experiment ID")],
	options: {
		dataDir: runOptions.dataDir,
		conclusion: string().required().desc("What the experiment showed"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(
			options.dataDir,
		).anvilRuns.experiments.finish.mutate({
			id: args.id as string,
			conclusion: options.conclusion,
			...callingAgent(),
		}),
	}),
});
