import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "Read the retained training log",
	args: [positional("id").required().desc("Run ID")],
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		if (options.ssh) {
			const { data } = await runOverSsh(
				options.ssh,
				["logs", args.id as string],
				options.dataDir,
			);
			return { data, message: (data as { log: string }).log };
		}
		const run = await localRunClient(options.dataDir).anvilRuns.get.query({
			id: args.id as string,
		});
		return {
			data: { log: run.logTail, truncated: run.logTruncated },
			message: run.logTail,
		};
	},
});
