import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { boolean, number, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { parseExamples } from "../brief";
import {
	localRunClient,
	runLinkOptions,
	runLinks,
	runOptions,
	startedMessage,
} from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description: "Score a model or a checkpoint on examples with known answers",
	options: {
		dataDir: runOptions.dataDir,
		...runLinkOptions,
		examples: string().desc(
			"JSONL file with prompt and expected on each line. Give this or --test-set",
		),
		testSet: string().desc(
			"Saved test set, such as 'math', or 'math@2' for an older version",
		),
		name: string().required().desc("Name for the run"),
		model: string().desc("Hugging Face model ID that is on this machine"),
		checkpointRun: string().desc("Run ID that saved a checkpoint"),
		checkpoint: string().desc("Checkpoint name of that run"),
		contains: boolean().desc("The same as --scoring contains"),
		scoring: string()
			.enum("exact", "contains", "number", "pattern")
			.desc(
				"An answer is correct when it is exactly the expected answer (default without a test set), contains it, ends with the same number, or matches it as a Python regular expression",
			),
		maxTokens: number()
			.int()
			.min(1)
			.max(2048)
			.desc("Most tokens in one answer (default from the expected answer)"),
		project: string().desc("Project name, path, or ID on this host"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		const client = localRunClient(options.dataDir);
		const { projectId } = await resolveRunTarget(client, options.project);
		const data = await client.anvilRuns.evaluate.mutate({
			id: randomUUID(),
			projectId,
			name: options.name,
			model: options.model,
			checkpointRunId: options.checkpointRun,
			checkpoint: options.checkpoint,
			maxTokens: options.maxTokens,
			scoring: options.scoring ?? (options.contains ? "contains" : undefined),
			testSet: options.testSet,
			examples: options.examples
				? parseExamples(await readFile(options.examples, "utf8"))
				: undefined,
			...runLinks(options),
		});
		return { data, message: startedMessage(data) };
	},
});
