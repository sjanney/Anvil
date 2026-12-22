import { positional } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { localRunClient, runOptions } from "../../local";

export default command({
	description: "Choose the setup that others in the experiment must beat",
	args: [
		positional("id").required().desc("Experiment ID"),
		positional("run").required().desc("ID of any run of that setup"),
	],
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(
			options.dataDir,
		).anvilRuns.experiments.setBaseline.mutate({
			id: args.id as string,
			runId: args.run as string,
		}),
	}),
});
