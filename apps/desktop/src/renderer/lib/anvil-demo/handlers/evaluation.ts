import type { TestSet } from "renderer/routes/_authenticated/_dashboard/training/hooks/useTestSets";
import { DEMO_ANSWERS } from "../fixtures";
import type { RunHandlers } from "./handler";
import { addFinishedRun, demoTemplate } from "./launch";

export const evaluationHandlers: RunHandlers = {
	evaluate: (input, host) => {
		const template = demoTemplate(host.demo.runs, "adapter-eval");
		return addFinishedRun(host, template, input, {
			spec: { ...template.spec, name: input.name, args: ["evaluate.py"] },
			configuration: {
				recipe: "evaluation",
				model: input.model,
				testSet: input.testSet,
			},
		});
	},
	answers: () => DEMO_ANSWERS,
	testSets: {
		list: (_, { demo }) =>
			demo.testSets.map(({ examples, ...set }) => ({
				...set,
				count: examples.length,
			})),
		get: ({ ref }, { demo }) =>
			demo.testSets.find(({ name, version }) => `${name}@${version}` === ref),
		save: (input, { demo, update }) => {
			const last = demo.testSets.find(({ name }) => name === input.name);
			const saved: TestSet = {
				...input,
				scoring: input.scoring ?? last?.scoring ?? "exact",
				id: Date.now(),
				maxTokens: input.maxTokens || null,
				version: (last?.version ?? 0) + 1,
				createdAt: Date.now(),
			};
			update((state) => ({ ...state, testSets: [saved, ...state.testSets] }));
			return { name: saved.name, version: saved.version, isNew: true };
		},
		remove: ({ name }, { update }) => {
			update((state) => ({
				...state,
				testSets: state.testSets.filter((set) => set.name !== name),
			}));
			return { removed: true };
		},
	},
};
