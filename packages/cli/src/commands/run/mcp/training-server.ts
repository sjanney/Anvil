import {
	experimentStartSchema,
	loraRunSchema,
	runAlertSchema,
	runLabelsSchema,
	runPlaceSchema,
	runSpecSchema,
	suggestRunName,
} from "@anvil/core";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CLIError } from "@superset/cli-framework";
import { z } from "zod";
import {
	briefRow,
	briefRun,
	listRuns,
	RUN_STATUSES,
	summarize,
} from "../brief";
import {
	callingAgent,
	type localRunClient,
	readPlaces,
	runLinks,
} from "../local";
import { resolveRunTarget } from "../target";
import { registerModelTools } from "./model-tools";
import { markOutsideText, OUTSIDE_TEXT_RULE } from "./outside-text";
import { structured, withSuggestions } from "./structured";
import { registerTeamTools } from "./team-tools";

const runId = { id: z.uuid().describe("Run ID") };
const project = z
	.string()
	.optional()
	.describe(
		"Project name, path, or ID. Omit it to use the current workspace's project.",
	);
const [localPlace, sshPlace] = runPlaceSchema.options;
const launchInput = { spec: runSpecSchema, project };
const freePlace = z
	.discriminatedUnion("kind", [localPlace, sshPlace])
	.optional()
	.describe(
		"Where to train: this machine (the default) or one of the user's own machines from places_list. A paid place is not possible here: use run_propose.",
	);
const requestId = z
	.uuid()
	.optional()
	.describe(
		"A new UUID that you choose. If a call fails or times out, repeat it with the same UUID: Anvil starts the run only once.",
	);
const linkInput = {
	experiment: z
		.uuid()
		.or(z.literal("none"))
		.optional()
		.describe(
			"Experiment ID. The run uses that experiment's budget. Without it, a new run joins the one active experiment of your workspace. Use none for a smoke run.",
		),
	hypothesis: z
		.string()
		.max(4000)
		.optional()
		.describe("What you expect this run to show, written before it starts"),
};
const { recipe: _, gpuCount: __, ...loraInput } = loraRunSchema.shape;
const starts = {
	readOnlyHint: false,
	destructiveHint: true,
	openWorldHint: true,
};
const writes = {
	readOnlyHint: false,
	destructiveHint: false,
	openWorldHint: false,
};
const search = {
	query: z.string().trim().max(120).describe("Words to search for"),
};
const reads = {
	readOnlyHint: true,
	destructiveHint: false,
	openWorldHint: false,
};

export function createTrainingServer(
	host: () => ReturnType<typeof localRunClient>,
) {
	const server = markOutsideText(
		withSuggestions(
			new McpServer(
				{ name: "anvil-training", version: "1.0.0" },
				{ instructions: OUTSIDE_TEXT_RULE },
			),
		),
	);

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
				batchSize: loraInput.batchSize.describe(
					"Rows in one batch. Halve it if the memory runs out",
				),
				accumulate: loraInput.accumulate.describe(
					"Batches in each step. Works like a larger batch in the same memory",
				),
				maxLength: loraInput.maxLength.describe("Tokens at which a row is cut"),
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
		"run_alert",
		{
			description:
				"Ask Anvil for one message while a run still trains, so you can stop a bad run early. It comes at the first condition that is met. A new call replaces the earlier one. The message at the end of the run still comes.",
			inputSchema: { ...runId, ...runAlertSchema.shape },
			annotations: writes,
		},
		async ({ id, ...conditions }) => {
			const alert = runAlertSchema.safeParse(conditions);
			if (!alert.success)
				throw new CLIError(
					alert.error.issues[0]?.message ?? "Give at least one condition",
				);
			return structured(
				await host().anvilRuns.alert.mutate({
					id,
					alert: alert.data,
					...callingAgent(),
				}),
			);
		},
	);
	server.registerTool(
		"run_note",
		{
			description:
				"Save the hypothesis or the conclusion of a run in its history.",
			inputSchema: {
				...runId,
				hypothesis: linkInput.hypothesis,
				conclusion: z
					.string()
					.max(4000)
					.optional()
					.describe("What the run showed, with the numbers that support it"),
			},
			annotations: writes,
		},
		async (input) =>
			structured({
				run: summarize(await host().anvilRuns.note.mutate(input)),
			}),
	);
	server.registerTool(
		"run_label",
		{
			description:
				"Rename, tag, pin or archive a run, so that a person finds it. Tag the runs of one idea with the same tag. Archive only runs that you started.",
			inputSchema: { ...runId, ...runLabelsSchema.shape },
			annotations: writes,
		},
		async (input) =>
			structured({
				run: summarize(await host().anvilRuns.label.mutate(input)),
			}),
	);
	server.registerTool(
		"experiment_start",
		{
			description:
				"Start an experiment: a goal, one metric, and a budget of runs and minutes. The metric is a number that each run reports: a key of metrics.json, a printed `METRIC name=value` or `name: value` line, or run_seconds for the time of the run. A run can be any command, not only training. Or give testSet, a saved test set: then score a checkpoint of each run with run_evaluate and that testSet, and the score belongs to the run. Such an evaluation uses time, but no run of the budget. Anvil refuses runs over the budget. Then launch runs with its ID.",
			inputSchema: { ...experimentStartSchema.shape, project },
			annotations: writes,
		},
		async ({ project, ...input }) => {
			const client = host();
			const target = await resolveRunTarget(client, project);
			return structured({
				experiment: await client.anvilRuns.experiments.start.mutate({
					...input,
					...target,
				}),
			});
		},
	);
	server.registerTool(
		"experiment_list",
		{
			description: "List the training experiments on this machine.",
			inputSchema: {},
			annotations: reads,
		},
		async () =>
			structured({
				experiments: await host().anvilRuns.experiments.list.query({}),
			}),
	);
	server.registerTool(
		"experiment_get",
		{
			description:
				"Get the runs, the remaining budget and the results of an experiment. Results group runs that differ only by seed. Runs whose data changed or is unknown are not repeats. The verdict compares the best candidate with the baseline. It is unproven until the gap is larger than the seeds can explain, and more setups need a larger gap. Then reason says why, and seedsNeeded is about how many seeds each of the two needs in total. If otherMetrics is set, no finished run has the metric: these are the names that exist.",
			inputSchema: { id: z.uuid().describe("Experiment ID") },
			annotations: reads,
		},
		async ({ id }) =>
			structured({
				experiment: await host().anvilRuns.experiments.get.query({ id }),
			}),
	);
	server.registerTool(
		"experiment_report",
		{
			description:
				"Get one page about an experiment, in Markdown: the result and its range, how sure Anvil is, every run that was tried with its reason, the time and money used, and what to try next. Each number links to its run. Show it to the user as it is, also when nothing beat the start.",
			inputSchema: { id: z.uuid().describe("Experiment ID") },
			annotations: reads,
		},
		async ({ id }) =>
			structured(await host().anvilRuns.experiments.report.query({ id })),
	);
	server.registerTool(
		"experiment_baseline",
		{
			description:
				"Choose the baseline of an experiment: the setup that others must beat. Pass any run of that setup. Without this, the baseline is the first setup that finished. Choose it before you look at other results.",
			inputSchema: {
				id: z.uuid().describe("Experiment ID"),
				run: z.uuid().describe("Run ID"),
			},
			annotations: writes,
		},
		async ({ id, run }) =>
			structured({
				experiment: await host().anvilRuns.experiments.setBaseline.mutate({
					id,
					runId: run,
				}),
			}),
	);
	server.registerTool(
		"experiment_finish",
		{
			description:
				"Close an experiment with a conclusion and cancel its unfinished runs. Anvil decides from the recorded metrics if the target was met.",
			inputSchema: {
				id: z.uuid().describe("Experiment ID"),
				conclusion: z.string().trim().min(1).max(4000),
			},
			annotations: { ...writes, destructiveHint: true },
		},
		async (input) =>
			structured({
				experiment: await host().anvilRuns.experiments.finish.mutate({
					...input,
					...callingAgent(),
				}),
			}),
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
	server.registerTool(
		"run_cancel",
		{
			description:
				"Cancel a queued or running training run. A running script has 30 seconds to save a checkpoint, so the status can be canceling at first.",
			inputSchema: runId,
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				openWorldHint: false,
				idempotentHint: true,
			},
		},
		async ({ id }) => {
			const run = await host().anvilRuns.cancel.mutate({
				id,
				...callingAgent(),
			});
			return structured({ run: summarize(run) });
		},
	);
	server.registerTool(
		"run_list",
		{
			description:
				"List training runs, newest first, with their main metrics. Use run_get for one run.",
			inputSchema: {
				limit: z.number().int().min(1).max(200).default(20),
				project: project.describe("Only runs of this project: name or ID"),
				status: z.enum(RUN_STATUSES).optional(),
				experiment: z.uuid().optional().describe("Experiment ID"),
				tag: z.string().optional().describe("Only runs with this tag"),
			},
			annotations: reads,
		},
		async ({ project, ...filter }) => {
			const client = host();
			const projectId =
				project && (await resolveRunTarget(client, project)).projectId;
			const runs = await listRuns(client, { ...filter, projectId });
			return structured({ runs: runs.map(briefRow) });
		},
	);
	server.registerTool(
		"run_get",
		{
			description:
				"Get the status, stop reason, metrics, checkpoints and recorded inputs of a training run. Long arguments are cut and the curve has 20 points: use full only if you need every value. Use run_logs for its output.",
			inputSchema: { ...runId, full: z.boolean().default(false) },
			annotations: reads,
		},
		async ({ id, full }) => {
			const run = await host().anvilRuns.get.query({ id });
			return structured({ run: full ? run : briefRun(run) }, { full });
		},
	);
	server.registerTool(
		"run_logs",
		{
			description: "Read the last output lines of a training run.",
			inputSchema: {
				...runId,
				lines: z.number().int().min(1).max(1000).default(100),
			},
			annotations: reads,
		},
		async ({ id, lines }) => {
			const run = await host().anvilRuns.get.query({ id });
			const all = run.logTail.trimEnd().split("\n");
			return structured({
				log: all.slice(-lines).join("\n"),
				truncated: run.logTruncated || all.length > lines,
			});
		},
	);
	server.registerTool(
		"checkpoints_list",
		{
			description: "List the checkpoints saved by a training run.",
			inputSchema: runId,
			annotations: reads,
		},
		async ({ id }) => {
			const { progress } = await host().anvilRuns.get.query({ id });
			return structured({ checkpoints: progress.checkpoints });
		},
	);
	server.registerTool(
		"models_search",
		{
			description: "Search the public Hugging Face model catalog.",
			inputSchema: search,
			annotations: { ...reads, openWorldHint: true },
		},
		async ({ query }) =>
			structured({ models: await host().anvilRuns.models.query({ query }) }),
	);
	server.registerTool(
		"datasets_search",
		{
			description: "Search the public Hugging Face dataset catalog.",
			inputSchema: search,
			annotations: { ...reads, openWorldHint: true },
		},
		async ({ query }) =>
			structured({
				datasets: await host().anvilRuns.datasets.query({ query }),
			}),
	);
	server.registerTool(
		"places_list",
		{
			description:
				"List where runs can train: the user's own machines (free) and the GPUs of paid providers with their price per hour, and the spending limits. Paid places need run_propose.",
			inputSchema: {},
			annotations: reads,
		},
		async () => structured({ places: await readPlaces(host()) }),
	);
	server.registerTool(
		"compute_status",
		{
			description:
				"Read local Python, disk space, CUDA GPUs, the training queue, and the limits that the user set for this machine.",
			inputSchema: {},
			annotations: reads,
		},
		async () => structured({ compute: await host().anvilRuns.compute.query() }),
	);
	server.registerTool(
		"training_setup",
		{
			description:
				"Read if this machine has the Python packages for run_fine_tune, or install them in a Python that belongs to Anvil. The user's own Python does not change. The install downloads several GB, so ask the user before you use action start. It goes on in the background: read the status again later.",
			inputSchema: {
				action: z.enum(["status", "start", "cancel"]).default("status"),
			},
			annotations: { ...writes, openWorldHint: true },
		},
		async ({ action }) => {
			const { anvilRuns } = host();
			if (action === "start") await anvilRuns.startTrainingSetup.mutate();
			if (action === "cancel") await anvilRuns.cancelTrainingSetup.mutate();
			return structured({ setup: await anvilRuns.trainingSetup.query() });
		},
	);
	registerModelTools(server, host, {
		project,
		experiment: linkInput.experiment,
		requestId,
	});
	registerTeamTools(server, host);
	return server;
}
