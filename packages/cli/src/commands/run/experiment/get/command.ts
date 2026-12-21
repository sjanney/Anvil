import { positional } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { localRunClient, runOptions } from "../../local";

export default command({
	description: "Show the results, runs, and remaining budget of an experiment",
	args: [positional("id").required().desc("Experiment ID")],
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilRuns.experiments.get.query(
			{
				id: args.id as string,
			},
		),
	}),
});
