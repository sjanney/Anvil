import { experimentStartSchema, MINUTE_MS } from "@anvil/core";
import { type DemoExperiment, makeDemoExperiment } from "../fixtures";
import type { DemoData } from "../store";
import type { RunHandlers } from "./handler";

const listExperiments = (demo: DemoData): DemoExperiment[] =>
	[...demo.experiments, makeDemoExperiment(demo.runs, demo.now)].map(
		(experiment) =>
			demo.stoppedExperiments.includes(experiment.id)
				? { ...experiment, status: "stopped" }
				: experiment,
	);

const noReport = () => ({ markdown: "", path: null });

export const experimentHandlers: RunHandlers = {
	experiments: {
		list: (_, { demo }) => listExperiments(demo),
		get: ({ id }, { demo }) =>
			listExperiments(demo).find((experiment) => experiment.id === id) ?? null,
		report: noReport,
		saveReport: noReport,
		start: ({ projectId, workspaceId: _, ...input }, { demo, update }) => {
			const { testSet, ...given } = experimentStartSchema.parse(input);
			const judge = demo.testSets.find(({ name }) => name === testSet);
			const now = Date.now();
			const experiment: DemoExperiment = {
				...makeDemoExperiment([], now),
				...given,
				metric: judge
					? `${judge.scoring}_match`
					: (given.metric ?? "validation_loss"),
				direction: judge ? "max" : (given.direction ?? "min"),
				testSet: judge ? `${judge.name}@${judge.version}` : null,
				id: crypto.randomUUID(),
				projectId,
				target: given.target ?? null,
				createdAt: now,
				budget: {
					runsLeft: given.maxRuns,
					msLeft: given.maxMinutes * MINUTE_MS,
					active: true,
				},
				results: {
					candidates: [],
					baseline: null,
					best: null,
					verdict: null,
					targetMet: false,
				},
			};
			update((state) => ({
				...state,
				experiments: [experiment, ...state.experiments],
			}));
			return experiment;
		},
		stop: ({ id }, { update }) => {
			update((state) => ({
				...state,
				stoppedExperiments: [...state.stoppedExperiments, id],
			}));
			return null;
		},
	},
};
