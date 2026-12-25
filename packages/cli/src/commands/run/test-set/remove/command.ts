import { positional } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { localRunClient, runOptions } from "../../local";

export default command({
	description:
		"Remove all versions of a test set. Runs that used it keep their results",
	args: [positional("name").required().desc("Name of the test set")],
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(
			options.dataDir,
		).anvilRuns.testSets.remove.mutate({ name: args.name as string }),
		message: "Removed",
	}),
});
