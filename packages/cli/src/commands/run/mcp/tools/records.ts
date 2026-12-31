import { runAlertSchema, runLabelsSchema } from "@anvil/core";
import { CLIError } from "@superset/cli-framework";
import { z } from "zod";
import {
	briefRow,
	briefRun,
	listRuns,
	RUN_STATUSES,
	summarize,
} from "../../brief";
import { callingAgent } from "../../local";
import { resolveRunTarget } from "../../target";
import { structured } from "../structured";
import {
	linkInput,
	project,
	type RegisterTools,
	reads,
	runId,
	writes,
} from "../tool-input";

/** Tools that read, label and cancel runs. */
export const registerRecordsTools: RegisterTools = (server, host) => {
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
};
