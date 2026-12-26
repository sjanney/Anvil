import { number, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description:
		"Find copies, broken rows and private information in a dataset before you train on it",
	args: [
		positional("dataset")
			.required()
			.desc("A JSONL, JSON, CSV or Parquet file, or a Hugging Face dataset ID"),
	],
	options: {
		dataDir: runOptions.dataDir,
		maxLength: number()
			.int()
			.min(16)
			.desc("Tokens at which the run cuts a row (default 512)"),
		project: string().desc("Project name, ID, or path"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const client = localRunClient(options.dataDir);
		return {
			data: await client.anvilRuns.datasetCheck.query({
				...(await resolveRunTarget(client, options.project)),
				dataset: args.dataset as string,
				maxLength: options.maxLength,
			}),
		};
	},
});
