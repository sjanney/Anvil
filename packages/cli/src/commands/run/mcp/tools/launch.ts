import {
	loraRunSchema,
	runPlaceSchema,
	runSpecSchema,
	suggestRunName,
} from "@anvil/core";
import { CLIError } from "@superset/cli-framework";
import { z } from "zod";
import { summarize } from "../../brief";
import { runLinks } from "../../local";
import { resolveRunTarget } from "../../target";
import { structured } from "../structured";
import {
	linkInput,
	project,
	type RegisterTools,
	requestId,
	runId,
	writes,
} from "../tool-input";

const [localPlace, sshPlace] = runPlaceSchema.options;
const launchInput = { spec: runSpecSchema, project };
const freePlace = z
	.discriminatedUnion("kind", [localPlace, sshPlace])
	.optional()
	.describe(
		"Where to train: this machine (the default) or one of the user's own machines from places_list. A paid place is not possible here: use run_propose.",
	);

const { recipe: _, gpuCount: __, ...loraInput } = loraRunSchema.shape;
const starts = {
	readOnlyHint: false,
	destructiveHint: true,
	openWorldHint: true,
};

/** Tools that start a run, or ask the user to. */
export const registerLaunchTools: RegisterTools = (server, host) => {
	server.registerTool(
		"run_launch",
		{
			description:
				"Start a training run on this machine, or on one of the user's own machines with place. The command runs from the project root without a shell. CPU runs start one at a time, in order. GPU runs start side by side when their GPUs are free. Without gpuCount or gpuIds the run uses the CPU. Returns the run ID. When the run ends, also when it is canceled or interrupted, Anvil sends a message to the agent session that launched it, if willNotify is true. If the user asks to review the run first, use run_propose.",
			inputSchema: {
				...launchInput,
				place: freePlace,
				...linkInput,
				requestId,
			},
			annotations: starts,
		},
		async ({ spec, project, place, requestId, ...links }) => {
			const client = host();
			const target = await resolveRunTarget(client, project);
			const run = await client.anvilRuns.launch.mutate({
				...target,
				id: requestId,
				spec,
				place,
				...runLinks(links),
			});
			return structured({ run: run && summarize(run) });
		},
	);
	server.registerTool(
		"run_fine_tune",
		{
			description:
				"Fine-tune a language model with Anvil's built-in LoRA recipe. No script is needed. It holds back 10% of the examples and measures the validation loss before and after training. It uses MLX on Apple chips, and PEFT on one NVIDIA GPU or the CPU. If Python packages are missing, the error gives the command that installs them. The run can download the model and dataset. Returns the run, and Anvil sends a message when it ends if willNotify is true. With propose, the user must approve the run first, and it can use a paid place.",
			inputSchema: {
				...loraInput,
				model: loraInput.model.describe(
					"Hugging Face model ID, for example HuggingFaceTB/SmolLM2-135M-Instruct",
				),
				dataset: loraInput.dataset.describe(
					"A JSONL, JSON, CSV or Parquet file, relative to the project, or a Hugging Face dataset ID",
				),
				examples: loraInput.examples.describe("Most examples to read"),
				name: loraInput.name.optional(),
				maxMinutes: z.number().int().min(1).optional().describe("Time limit"),
				propose: z
					.boolean()
					.default(false)
					.describe("Show the run to the user for approval first"),
				project,
				place: runPlaceSchema
					.optional()
					.describe(
						"Where to train, from places_list. The default is this machine. A paid place needs propose.",
					),
				...linkInput,
				requestId,
			},
			annotations: starts,
		},
		async ({
			project,
			name,
			experiment,
			hypothesis,
			place,
			maxMinutes,
			propose,
			requestId,
			...input
		}) => {
			if (place?.kind === "provider" && !propose)
				throw new CLIError(
					"This place costs the user money, and only the user can approve that",
					"Call this tool again with propose: true.",
				);
			const client = host();
			const request = {
				...(await resolveRunTarget(client, project)),
				run: {
					...input,
					recipe: "lora" as const,
					name: name ?? suggestRunName(input.model, input.dataset),
				},
				place,
				maxMinutes,
				...runLinks({ experiment, hypothesis }),
			};
			if (propose)
				return structured(await client.anvilRuns.proposeGuided.mutate(request));
			const run = await client.anvilRuns.launchGuided.mutate({
				...request,
				id: requestId,
			});
			return structured({ run: run && summarize(run) });
		},
	);
	server.registerTool(
		"run_again",
		{
			description:
				"Run a training run again, in the same place. A run of a paid place needs run_propose. Give a new seed to measure how much results vary. Returns the new run and what changed since the original: code, Python packages and data. With exact, the run uses the saved code of the original.",
			inputSchema: {
				...runId,
				seed: runSpecSchema.shape.seed,
				name: runSpecSchema.shape.name.optional(),
				exact: z
					.boolean()
					.optional()
					.describe(
						"Use the saved code. The script must read ignored files, such as data, from ANVIL_PROJECT_DIR.",
					),
				...linkInput,
				requestId,
			},
			annotations: starts,
		},
		async ({ id, seed, name, exact, requestId, ...links }) => {
			const { run, differences } = await host().anvilRuns.rerun.mutate({
				id,
				newId: requestId,
				seed,
				name,
				exact,
				freeOnly: true,
				...runLinks(links),
			});
			return structured({ run: run && summarize(run), differences });
		},
	);
	server.registerTool(
		"run_resume",
		{
			description:
				"Start a new run that continues from a checkpoint of an ended run, in the same place. A run of a paid place needs run_propose. The script must read ANVIL_RESUME_FROM; a script that ignores it starts from zero.",
			inputSchema: {
				...runId,
				checkpoint: z
					.string()
					.optional()
					.describe("Checkpoint name. Omit it to use the newest one."),
				name: runSpecSchema.shape.name.optional(),
				maxMinutes: z.number().int().min(1).optional(),
				...linkInput,
				requestId,
			},
			annotations: starts,
		},
		async ({ id, checkpoint, name, maxMinutes, requestId, ...links }) => {
			const run = await host().anvilRuns.resume.mutate({
				id,
				newId: requestId,
				checkpoint,
				name,
				maxMinutes,
				freeOnly: true,
				...runLinks(links),
			});
			return structured({ run: run && summarize(run) });
		},
	);
	server.registerTool(
		"run_propose",
		{
			description:
				"Show a training run to the user for approval in Anvil. It starts only after the user approves it. If the user declines it, Anvil sends you a message. Use this when the user asks to review a run before it starts, and always for a paid place (kind provider): it costs the user money, and only the user can approve it.",
			inputSchema: {
				...launchInput,
				place: runPlaceSchema
					.optional()
					.describe("Where to train. See places_list for machines and prices."),
				...linkInput,
			},
			annotations: writes,
		},
		async ({ spec, project, place, ...links }) => {
			const client = host();
			const target = await resolveRunTarget(client, project);
			return structured(
				await client.anvilRuns.propose.mutate({
					...target,
					spec,
					place,
					...runLinks(links),
				}),
			);
		},
	);
};
