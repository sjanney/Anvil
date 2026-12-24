import { boolean, positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { briefRun } from "../brief";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";

export default command({
	description: "Show a run and its artifacts",
	args: [positional("id").required().desc("Run ID")],
	options: {
		...runOptions,
		full: boolean().desc("Include the log, all metrics and long arguments"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options: { ssh, dataDir, full } }) => {
		const id = args.id as string;
		if (ssh) return runOverSsh(ssh, ["get", id, ...toFlags({ full })], dataDir);
		const run = await localRunClient(dataDir).anvilRuns.get.query({ id });
		return { data: full ? run : briefRun(run) };
	},
});
