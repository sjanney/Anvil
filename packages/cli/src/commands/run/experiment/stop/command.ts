import { positional } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { callingAgent, localRunClient, runOptions } from "../../local";

export default command({
	description: "Stop an experiment and cancel its unfinished runs",
	args: [positional("id").required().desc("Experiment ID")],
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(
			options.dataDir,
		).anvilRuns.experiments.stop.mutate({
			id: args.id as string,
			...callingAgent(),
		}),
	}),
});
