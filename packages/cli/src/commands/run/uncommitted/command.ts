import { positional, string, table } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description: "List the uncommitted files that a run saves with its code",
	args: [
		positional("id").desc("Run ID. Without it, what a run would save now"),
	],
	options: {
		...runOptions,
		project: string().desc("Project name, path, or ID on this host"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string | undefined;
		if (options.ssh)
			return runOverSsh(
				options.ssh,
				[
					"uncommitted",
					...(id ? [id] : []),
					...toFlags({ project: options.project }),
				],
				options.dataDir,
			);
		const client = localRunClient(options.dataDir);
		return {
			data: id
				? await client.anvilRuns.savedFiles.query({ id })
				: await client.anvilRuns.filesToSave.query(
						await resolveRunTarget(client, options.project),
					),
		};
	},
	display: (data) => {
		if (!data)
			return "A run would save no code. This is not a Git project, or its changes are over 100 MB.";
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
