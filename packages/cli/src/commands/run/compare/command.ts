import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "Compare evaluation metrics from two runs in the same project",
	args: [
		positional("baseline").required().desc("Baseline run ID"),
		positional("candidate").required().desc("Candidate run ID"),
	],
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const baselineId = args.baseline as string;
		const candidateId = args.candidate as string;
		if (options.ssh)
			return runOverSsh(
				options.ssh,
				["compare", baselineId, candidateId],
				options.dataDir,
			);
		return {
			data: await localRunClient(options.dataDir).anvilRuns.compare.query({
				baselineId,
				candidateId,
			}),
		};
	},
});
