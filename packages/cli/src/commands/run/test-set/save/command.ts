import { readFile } from "node:fs/promises";
import { number, positional, string } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { parseExamples } from "../../brief";
import { localRunClient, runOptions } from "../../local";

export default command({
	description:
		"Save examples as a test set. The same name again makes a new version",
	args: [positional("name").required().desc("Name of the test set")],
	options: {
		dataDir: runOptions.dataDir,
		examples: string()
			.required()
			.desc("JSONL file with prompt and expected on each line"),
		scoring: string()
			.enum("exact", "contains", "number", "pattern")
			.desc("How to score the answers (default exact)"),
		maxTokens: number()
			.int()
			.min(1)
			.max(2048)
			.desc("Most tokens in one answer (default from the expected answer)"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const data = await localRunClient(
			options.dataDir,
		).anvilRuns.testSets.save.mutate({
			name: args.name as string,
			scoring: options.scoring,
			maxTokens: options.maxTokens,
			examples: parseExamples(await readFile(options.examples, "utf8")),
		});
		return {
			data,
			message: `${data.name}@${data.version}${data.isNew ? "" : " (no change)"}`,
		};
	},
});
