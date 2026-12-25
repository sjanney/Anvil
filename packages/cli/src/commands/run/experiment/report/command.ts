import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { positional, string } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { localRunClient, runOptions } from "../../local";

export default command({
	description:
		"Write one page about an experiment: the result, how sure it is, what was tried, the budget, and what next",
	args: [positional("id").required().desc("Experiment ID")],
	options: {
		dataDir: runOptions.dataDir,
		out: string().desc(
			"Write the report to this .md file, instead of printing it",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const { markdown } = await localRunClient(
			options.dataDir,
		).anvilRuns.experiments.report.query({ id: args.id as string });
		if (!options.out) return { data: { markdown }, message: markdown };
		const file = resolve(options.out);
		writeFileSync(file, markdown);
		return { data: { markdown, file }, message: `Wrote ${file}` };
	},
});
