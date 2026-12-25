import { boolean, positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";

export default command({
	description:
		"Put the code, settings, versions and scores of a run in a folder to share",
	args: [positional("id").required().desc("Run ID")],
	options: {
		...runOptions,
		list: boolean().desc("Only list the files, and write nothing"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string;
		const { ssh, dataDir, list } = options;
		if (ssh)
			return runOverSsh(ssh, ["export", id, ...toFlags({ list })], dataDir);
		const runs = localRunClient(dataDir).anvilRuns;
		const data = list
			? await runs.resultFiles.query({ id })
			: await runs.exportResult.mutate({ id });
		return {
			data,
			message: [
				...data.files.map(({ path }) => path),
				...data.leftOut.map(
					({ path, reason }) => `Left out: ${path} (${reason})`,
				),
				...(data.hasCode ? [] : ["Anvil has no saved code for this run."]),
				list ? "Nothing was written." : `Exported to ${data.path}`,
			].join("\n"),
		};
	},
});
