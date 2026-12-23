import { boolean, number, positional, string } from "@superset/cli-framework";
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
	description: "Run a training run again and report what changed since",
	args: [positional("id").required().desc("Run ID")],
	options: {
		...runOptions,
		...runLinkOptions,
		seed: number().int().min(0).desc("Use a different seed"),
		name: string().desc("Name for the new run"),
		exact: boolean().desc("Use the code snapshot of the original run"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string;
		const { ssh, dataDir, seed, name, exact, experiment, hypothesis } = options;
		if (ssh)
			return runOverSsh(
				ssh,
				[
					"again",
					id,
					...toFlags({ seed, name, exact, experiment, hypothesis }),
				],
				dataDir,
			);
		const data = await localRunClient(dataDir).anvilRuns.rerun.mutate({
			id,
			seed,
			name,
			exact,
			// A paid run needs a proposal that a person approves.
			freeOnly: true,
			...runLinks(options),
		});
		return { data };
	},
});
