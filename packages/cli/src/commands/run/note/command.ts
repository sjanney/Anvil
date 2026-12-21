import { positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";

export default command({
	description: "Save the hypothesis or the conclusion of a run",
	args: [positional("id").required().desc("Run ID")],
	options: {
		...runOptions,
		hypothesis: string().desc("What you expect this run to show"),
		conclusion: string().desc("What this run showed"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string;
		const { ssh, dataDir, hypothesis, conclusion } = options;
		if (ssh)
			return runOverSsh(
				ssh,
				["note", id, ...toFlags({ hypothesis, conclusion })],
				dataDir,
			);
		const data = await localRunClient(dataDir).anvilRuns.note.mutate({
			id,
			hypothesis,
			conclusion,
		});
		return { data, message: "Saved" };
	},
});
