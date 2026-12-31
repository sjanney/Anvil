import type { TestSet } from "renderer/routes/_authenticated/_dashboard/training/hooks/useTestSets";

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
