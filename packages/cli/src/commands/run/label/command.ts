import { parseTags, runLabelsSchema } from "@anvil/core";
import { boolean, CLIError, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";

export default command({
	description: "Rename, tag, pin or archive a run",
	args: [positional("id").required().desc("Run ID")],
	options: {
		...runOptions,
		name: string().desc("New name"),
		tags: string().desc(
			'All tags of the run, for example "support,rank 16". Use "" for none',
		),
		pin: boolean().desc("Keep it at the top. Undo it with --no-pin"),
		archive: boolean().desc(
			"Hide an ended run from the list. Undo it with --no-archive",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const id = args.id as string;
		const { ssh, dataDir, name, tags, pin, archive } = options;
		const toggle = (flag: string, value: boolean | undefined) =>
			value === undefined ? [] : [value ? `--${flag}` : `--no-${flag}`];
		if (ssh)
			return runOverSsh(
				ssh,
				[
					"label",
					id,
					...toFlags({ name, tags }),
					...toggle("pin", pin),
					...toggle("archive", archive),
				],
				dataDir,
			);
		const labels = runLabelsSchema.safeParse({
			name,
			tags: tags === undefined ? undefined : parseTags(tags),
			pinned: pin,
			archived: archive,
		});
		if (!labels.success)
			throw new CLIError(labels.error.issues[0]?.message ?? "Invalid labels");
		const data = await localRunClient(dataDir).anvilRuns.label.mutate({
			id,
			...labels.data,
		});
		return { data, message: "Saved" };
	},
});
