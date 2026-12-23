import { number, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import {
	localRunClient,
	runLinkOptions,
	runLinks,
	runOptions,
	runOverSsh,
	toFlags,
} from "../local";

export default command({
	description: "Start a new run from a checkpoint of an ended run",
	args: [positional("id").required().desc("Run ID")],
	options: {
		...runOptions,
		...runLinkOptions,
		checkpoint: string().desc("Checkpoint name. Defaults to the newest one"),
		name: string().desc("Name for the new run"),
		maxMinutes: number().int().min(1).desc("Time limit for the new run"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string;
		const { ssh, dataDir, checkpoint, name, maxMinutes } = options;
		if (ssh)
			return runOverSsh(
				ssh,
				[
					"resume",
					id,
					...toFlags({
						checkpoint,
						name,
						"max-minutes": maxMinutes,
						experiment: options.experiment,
						hypothesis: options.hypothesis,
					}),
				],
				dataDir,
			);
		const data = await localRunClient(dataDir).anvilRuns.resume.mutate({
			id,
			checkpoint,
			name,
			maxMinutes,
			// A paid run needs a proposal that a person approves.
			freeOnly: true,
			...runLinks(options),
		});
		return { data, message: data ? `${data.id} (${data.status})` : undefined };
	},
});
