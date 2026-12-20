import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "Queue a new run from a saved checkpoint",
	args: [
		positional("id").required().desc("Source run ID"),
		positional("checkpoint")
			.required()
			.desc("Checkpoint file or directory name"),
	],
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string;
		const checkpoint = args.checkpoint as string;
		if (options.ssh)
			return runOverSsh(
				options.ssh,
				["resume", id, "--", checkpoint],
				options.dataDir,
			);
		const data = await localRunClient(options.dataDir).anvilRuns.resume.mutate({
			id,
			checkpoint,
		});
		return { data, message: `${data.id} (${data.status})` };
	},
});
