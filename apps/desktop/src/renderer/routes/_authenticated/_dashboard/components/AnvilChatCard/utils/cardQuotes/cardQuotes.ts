import type { ComparedAnswer } from "../answerChanges";
import type { SeedGroup } from "../seedGroups";

// The agent reads these, so they stay in English like the prompts in runPrompts.

const MAX_TEXT = 600;
const clip = (text: string) =>
	text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;

export const stepQuote = (
	metric: string,
	step: number,
	values: readonly { id: string; name: string; value: number | null }[],
) =>
	[
		`${metric} near step ${step}:`,
		...values.map(
			({ id, name, value }) => `- ${name} (run ${id}): ${value ?? "no value"}`,
		),
	].join("\n");

export const seedsQuote = (metric: string, groups: readonly SeedGroup[]) =>
	[
		`${metric} by seed:`,
		...groups.map(
			({ name, values }) =>
				`- ${name}: ${values.map(({ seed, value }) => `seed ${seed ?? "none"} = ${value}`).join(", ")}`,
		),
	].join("\n");

export const answersQuote = (
	runId: string,
	answers: readonly ComparedAnswer[],
) =>
	[
		`Answers from eval run ${runId}:`,
		...answers.map(
			({ prompt, expected, before, after, change }) =>
				`- ${change}: ${JSON.stringify({ prompt: clip(prompt), expected: clip(expected), before: clip(before), after: clip(after) })}`,
		),
	].join("\n");

export const examplesQuote = (
	file: string,
	examples: readonly {
		index: number;
		turns: readonly { role: string; content: string }[];
	}[],
) =>
	[
		`Examples from ${file}, counted from 1:`,
		...examples.map(
			({ index, turns }) =>
				`- ${index + 1}: ${turns.map(({ role, content }) => `${role}: ${clip(content)}`).join(" | ")}`,
		),
	].join("\n");
