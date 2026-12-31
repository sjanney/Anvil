import { experimentStartSchema } from "@anvil/core";
import { z } from "zod";
import { callingAgent } from "../../local";
import { resolveRunTarget } from "../../target";
import { structured } from "../structured";
import { project, type RegisterTools, reads, writes } from "../tool-input";

/** Tools for a goal with a budget of runs. */
export const registerExperimentsTools: RegisterTools = (server, host) => {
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
};
