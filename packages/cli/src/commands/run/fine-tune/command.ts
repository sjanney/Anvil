import { loraRunSchema, suggestRunName } from "@anvil/core";
import { boolean, CLIError, number, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import {
	localRunClient,
	machineOption,
	machinePlace,
	runLinkOptions,
	runLinks,
	runOptions,
	runOverSsh,
	startedMessage,
	toFlags,
} from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description: "Fine-tune a language model with the built-in LoRA recipe",
	options: {
		...runOptions,
		...runLinkOptions,
		...machineOption,
		project: string().desc("Project name, path, or ID on this host"),
		model: string().required().desc("Hugging Face model ID"),
		dataset: string()
			.required()
			.desc(
				"A JSONL, CSV or Parquet file in the project, or a Hugging Face dataset ID",
			),
		name: string().desc("Name for the training run"),
		steps: number().int().min(1).desc("Training steps (default 200)"),
		examples: number()
			.int()
			.min(4)
			.desc("Most examples to read (default 1000)"),
		rank: number().int().min(1).desc("LoRA rank (default 16)"),
		learningRate: number().desc("Learning rate (default 0.0002)"),
		batchSize: number().int().min(1).desc("Rows in one batch (default 4)"),
		accumulate: number()
			.int()
			.min(1)
			.desc("Batches in each step, for a larger batch in the same memory"),
		maxLength: number()
			.int()
			.min(16)
			.desc("Tokens at which a row is cut (default 512)"),
		seed: number().int().min(0).desc("Random seed (default 0)"),
		maxMinutes: number().int().min(1).desc("Time limit for the run"),
		propose: boolean().desc("Show the run for approval in Anvil first"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		const {
			ssh,
			dataDir,
			project,
			experiment,
			hypothesis,
			machine,
			maxMinutes,
			propose,
			...input
		} = options;
		if (ssh) {
			const { learningRate, batchSize, maxLength, ...rest } = input;
			return runOverSsh(
				ssh,
				[
					"fine-tune",
					...toFlags({
						...rest,
						"learning-rate": learningRate,
						"batch-size": batchSize,
						"max-length": maxLength,
						project,
						experiment,
						hypothesis,
						machine,
						"max-minutes": maxMinutes,
						propose,
					}),
				],
				dataDir,
			);
		}
		const run = loraRunSchema.safeParse({
			...input,
			recipe: "lora",
			name: input.name ?? suggestRunName(input.model, input.dataset),
		});
		if (!run.success)
			throw new CLIError(
				run.error.issues
					.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
					.join("\n"),
			);
		const client = localRunClient(dataDir);
		const request = {
			...(await resolveRunTarget(client, project)),
			run: run.data,
			place: machinePlace(machine),
			maxMinutes,
			...runLinks({ experiment, hypothesis }),
		};
		if (propose) {
			const data = await client.anvilRuns.proposeGuided.mutate(request);
			return { data, message: `anvilProposalId=${data.id}` };
		}
		const data = await client.anvilRuns.launchGuided.mutate(request);
		return { data, message: startedMessage(data) };
	},
});
