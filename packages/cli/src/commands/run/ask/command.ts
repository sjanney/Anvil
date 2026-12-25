import { readFile } from "node:fs/promises";
import { number, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../local";

export default command({
	description: "Send one prompt to a model or a checkpoint on this machine",
	args: [positional("prompt").required().desc("The prompt")],
	options: {
		dataDir: runOptions.dataDir,
		model: string().desc("Hugging Face model ID that is on this machine"),
		checkpointRun: string().desc("Run ID that saved a checkpoint"),
		checkpoint: string().desc("Checkpoint name of that run"),
		maxTokens: number().int().min(1).max(1024).desc("Most tokens to write"),
		system: string().desc("Instructions that come before the prompt"),
		history: string().desc(
			'JSON file with earlier questions: [{"prompt": "...", "answer": "..."}]',
		),
		temperature: number()
			.min(0)
			.max(2)
			.desc("How random the answer is (default 0, the same each time)"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const data = await localRunClient(
			options.dataDir,
		).anvilRuns.playground.mutate({
			prompt: args.prompt as string,
			model: options.model,
			checkpointRunId: options.checkpointRun,
			checkpoint: options.checkpoint,
			maxTokens: options.maxTokens,
			system: options.system,
			temperature: options.temperature,
			history: options.history
				? JSON.parse(await readFile(options.history, "utf8"))
				: undefined,
		});
		return {
			data,
			message: data.cut
				? `${data.text}\n\n(Stopped at the length limit. Use --max-tokens for a longer answer.)`
				: data.text,
		};
	},
});
