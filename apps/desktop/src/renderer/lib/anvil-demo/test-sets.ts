import type { TestSet } from "renderer/routes/_authenticated/_dashboard/training/evals/hooks/useTestSets";
import type { DemoData } from "./store";

const SUPPORT = [
	["My card was charged twice this month.", "billing"],
	["The app closes when I open a report.", "bug"],
	["Can you add a dark theme?", "feature"],
	["I cannot sign in after the update.", "bug"],
] as const;

export function makeDemoTestSets(now: number): TestSet[] {
	const set = (version: number, rows: number, hours: number): TestSet => ({
		id: version,
		name: "Support messages",
		version,
		scoring: "contains",
		maxTokens: null,
		examples: SUPPORT.slice(0, rows).map(([prompt, expected]) => ({
			prompt,
			expected,
		})),
		createdAt: now - hours * 3_600_000,
	});
	return [set(2, 4, 2), set(1, 3, 30)];
}

export function respondToTestSets(
	path: string,
	input: Record<string, unknown>,
	{ testSets }: DemoData,
	update: (apply: (demo: DemoData) => DemoData) => void,
) {
	const change = (sets: TestSet[]) =>
		update((demo) => ({ ...demo, testSets: sets }));
	switch (path) {
		case "anvilRuns.testSets.list":
			return testSets.map(({ examples, ...set }) => ({
				...set,
				count: examples.length,
			}));
		case "anvilRuns.testSets.get":
			return testSets.find(
				({ name, version }) => `${name}@${version}` === input.ref,
			);
		case "anvilRuns.testSets.save": {
			const name = String(input.name);
			const last = testSets.find((set) => set.name === name);
			const saved = {
				...(input as unknown as TestSet),
				id: Date.now(),
				maxTokens: Number(input.maxTokens) || null,
				version: (last?.version ?? 0) + 1,
				createdAt: Date.now(),
			};
			change([saved, ...testSets]);
			return { name, version: saved.version, isNew: true };
		}
		default:
			change(testSets.filter((set) => set.name !== input.name));
			return { removed: true };
	}
}
