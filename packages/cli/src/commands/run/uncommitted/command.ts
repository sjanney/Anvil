import { positional, table } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "List the uncommitted files that a run saved with its code",
	args: [positional("id").required().desc("Run ID")],
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string;
		if (options.ssh)
			return runOverSsh(options.ssh, ["uncommitted", id], options.dataDir);
		return {
			data: await localRunClient(options.dataDir).anvilRuns.savedFiles.query({
				id,
			}),
		};
	},
	display: (data) => {
		const { files, total, committed } = data as {
			files: Record<string, unknown>[];
			total: number;
			committed: number;
		};
		const rest = `${total} uncommitted, ${committed} the same as in the commit`;
		return files.length > 0
			? `${table(files, ["change", "sizeBytes", "path"], ["CHANGE", "BYTES", "FILE"])}\n\n${rest}`
			: rest;
	},
});
