import { positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "Make a Git branch with the code of a run",
	args: [positional("id").required().desc("Run ID")],
	options: { ...runOptions },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string;
		const { ssh, dataDir } = options;
		if (ssh) return runOverSsh(ssh, ["branch", id], dataDir);
		const data = await localRunClient(dataDir).anvilRuns.createBranch.mutate({
			id,
		});
		const { branch, leftOut } = data;
		return {
			data,
			message: [
				`Created the branch ${branch}`,
				...(leftOut.length > 0
					? [`Left out, because they are not code: ${leftOut.join(", ")}`]
					: []),
			].join("\n"),
		};
	},
});
