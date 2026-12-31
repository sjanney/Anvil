import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { compareAnswers } from "@anvil/core";
import { CLIError } from "@superset/cli-framework";
import { z } from "zod";
import { compareRuns, parseExamples, summarize } from "../../brief";
import { runLinks } from "../../local";
import { resolveRunTarget } from "../../target";
import { structured } from "../structured";
import {
	linkInput,
	project,
	type RegisterTools,
	reads,
	requestId,
} from "../tool-input";

const modelChoice = {
	model: z
		.string()
		.optional()
		.describe(
			"Hugging Face model ID that is already on this machine. Give this or checkpointRun.",
		),
	checkpointRun: z.uuid().optional().describe("Run ID that saved a checkpoint"),
	checkpoint: z
		.string()
		.optional()
		.describe("Checkpoint name of that run, from checkpoints_list"),
};

function chosenModel({
	model,
	checkpointRun,
	checkpoint,
}: {
	model?: string;
	checkpointRun?: string;
	checkpoint?: string;
}) {
	if (Boolean(model) === Boolean(checkpointRun))
		throw new CLIError("Give a model or a checkpointRun, not both");
	return { model, checkpointRunId: checkpointRun, checkpoint };
}

/** Tools that judge models. */
export const registerEvaluationTools: RegisterTools = (server, host) => {
	server.registerTool(
		"run_evaluate",
		{
			description:
				"Score a model or a checkpoint on up to 1,000 examples with known answers, as a run on this machine. An answer counts if it is exactly the expected answer, contains it, ends with the same number, or matches a pattern. Score the base model and the trained checkpoint on the same examples, then use runs_compare and run_answers. The model must already be on this machine.",
			inputSchema: {
				...modelChoice,
				name: z.string().trim().min(1).max(120).describe("Name of the run"),
				examples: z
					.array(z.object({ prompt: z.string(), expected: z.string() }))
					.min(1)
					.max(1000)
					.optional()
					.describe("The examples. Give these, examplesFile or testSet."),
				testSet: z
					.string()
					.optional()
					.describe(
						"A saved test set from test_sets_list, such as math, or math@2 for an older version. Its scoring and maxTokens count unless you give others.",
					),
				examplesFile: z
					.string()
					.optional()
					.describe(
						"JSONL file with prompt and expected (or completion) on each line. A relative path starts at your current folder.",
					),
				scoring: z
					.enum(["exact", "contains", "number", "pattern"])
					.optional()
					.describe(
						"number compares the last number in the answer with the expected number, for a model that shows its steps. pattern takes expected as a Python regular expression. The default is exact, or what the test set says.",
					),
				maxTokens: z
					.number()
					.int()
					.min(1)
					.max(2048)
					.optional()
					.describe(
						"Most tokens in one answer. The default fits only short answers, so raise it for a model that explains its steps.",
					),
				project,
				experiment: linkInput.experiment,
				requestId,
			},
			annotations: { ...reads, readOnlyHint: false },
		},
		async ({
			name,
			examples,
			examplesFile,
			testSet,
			scoring,
			maxTokens,
			project,
			experiment,
			requestId,
			...choice
		}) => {
			if ([examples, examplesFile, testSet].filter(Boolean).length !== 1)
				throw new CLIError("Give one of examples, examplesFile and testSet");
			const client = host();
			const { projectId } = await resolveRunTarget(client, project);
			const run = await client.anvilRuns.evaluate.mutate({
				...chosenModel(choice),
				id: requestId ?? randomUUID(),
				projectId,
				name,
				scoring,
				maxTokens,
				testSet,
				examples: examplesFile
					? parseExamples(await readFile(examplesFile, "utf8"))
					: examples,
				...runLinks({ experiment }),
			});
			return structured({ run: run && summarize(run) });
		},
	);
	server.registerTool(
		"test_sets_list",
		{
			description:
				"List the saved test sets on this machine: the name, the version, how many examples, and how answers are scored. Each version is a row, and never changes. Give the name to run_evaluate.",
			annotations: reads,
		},
		async () =>
			structured({ testSets: await host().anvilRuns.testSets.list.query() }),
	);
	server.registerTool(
		"test_set_save",
		{
			description:
				"Save examples with known answers under a name, so that people and agents can score every model on the same ones. The same name again makes a new version, and the old versions stay. Do not save examples that a model trains on.",
			inputSchema: {
				name: z.string().trim().min(1).max(100),
				examplesFile: z
					.string()
					.describe(
						"JSONL file with prompt and expected (or completion) on each line. A relative path starts at your current folder.",
					),
				scoring: z.enum(["exact", "contains", "number", "pattern"]).optional(),
				maxTokens: z.number().int().min(1).max(2048).optional(),
			},
			annotations: { ...reads, readOnlyHint: false },
		},
		async ({ name, examplesFile, scoring, maxTokens }) =>
			structured(
				await host().anvilRuns.testSets.save.mutate({
					name,
					scoring,
					maxTokens,
					examples: parseExamples(await readFile(examplesFile, "utf8")),
				}),
			),
	);
	server.registerTool(
		"run_answers",
		{
			description:
				"Read the answers of an evaluation run: each prompt, the expected answer, what the model said, and if it is correct. An answer with cut reached the length limit, and can be wrong only for that reason. Then evaluate again with a higher maxTokens.",
			inputSchema: {
				id: z.uuid().describe("Run ID"),
				wrongOnly: z.boolean().default(false),
				limit: z.number().int().min(1).max(200).default(20),
			},
			annotations: reads,
		},
		async ({ id, wrongOnly, limit }) => {
			const all = await host().anvilRuns.answers.query({ id });
			const answers = wrongOnly ? all.filter(({ correct }) => !correct) : all;
			return structured({
				answers: answers.slice(0, limit),
				total: answers.length,
			});
		},
	);
	server.registerTool(
		"answers_compare",
		{
			description:
				"Compare the answers of two evaluation runs on the same examples: which examples only the first or only the second model got right, and how many both got right or wrong. Use it to see what training fixed and what it broke.",
			inputSchema: {
				first: z.uuid().describe("Run ID, for example of the base model"),
				second: z.uuid().describe("Run ID, for example of the checkpoint"),
				limit: z
					.number()
					.int()
					.min(1)
					.max(200)
					.default(20)
					.describe("The most examples to list for each model"),
			},
			annotations: reads,
		},
		async ({ first, second, limit }) => {
			const [before = [], after = []] = await Promise.all(
				[first, second].map((id) => host().anvilRuns.answers.query({ id })),
			);
			if (before.length === 0 || after.length === 0)
				throw new Error(
					`${before.length === 0 ? first : second} has no answers. Both runs must be finished evaluations.`,
				);
			const { onlyFirst, onlySecond, ...counts } = compareAnswers(
				before,
				after,
			);
			return structured({
				...counts,
				onlyFirstRight: onlyFirst.length,
				onlySecondRight: onlySecond.length,
				onlyFirst: onlyFirst.slice(0, limit),
				onlySecond: onlySecond.slice(0, limit),
			});
		},
	);
	server.registerTool(
		"runs_compare",
		{
			description:
				"Compare the metrics of 2 to 10 runs side by side. It also says if each run used the same code and data as the first one, or null if Anvil did not record that. One run for each setup proves nothing: repeat with other seeds.",
			inputSchema: { ids: z.array(z.uuid()).min(2).max(10) },
			annotations: reads,
		},
		async ({ ids }) => {
			const client = host();
			return structured(
				compareRuns(
					await Promise.all(
						ids.map((id) => client.anvilRuns.get.query({ id })),
					),
				),
			);
		},
	);
	server.registerTool(
		"model_ask",
		{
			description:
				"Send one prompt to a model or a checkpoint on this machine and read its answer. Use it to find problems, not to prove quality. It does not work while a run trains on this machine.",
			inputSchema: {
				...modelChoice,
				prompt: z.string().trim().min(1).max(4096),
				maxTokens: z.number().int().min(1).max(1024).optional(),
				system: z
					.string()
					.max(4096)
					.optional()
					.describe("Instructions that come before the prompt"),
				temperature: z
					.number()
					.min(0)
					.max(2)
					.optional()
					.describe("0, the default, gives the same answer each time"),
				history: z
					.array(z.object({ prompt: z.string(), answer: z.string() }))
					.max(50)
					.optional()
					.describe(
						"For a follow-up: earlier prompts with the answers of this model, oldest first. leftOut in the result counts those that did not fit",
					),
			},
			annotations: reads,
		},
		async ({ prompt, maxTokens, system, temperature, history, ...choice }) =>
			structured({
				answer: await host().anvilRuns.playground.mutate({
					...chosenModel(choice),
					prompt,
					maxTokens,
					system,
					temperature,
					history,
				}),
			}),
	);
};
