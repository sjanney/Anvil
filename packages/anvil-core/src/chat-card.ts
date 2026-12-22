import { z } from "zod";
import { MAX_PLANNED_SEEDS } from "./run-plan";

/** The language of a fenced block that the chat draws as a card. */
export const CHAT_CARD_FENCE = "anvil-card";

const runId = z.uuid();
const title = z.string().trim().min(1).max(120).optional();
const metric = z.string().trim().min(1).max(100).optional();

export const compareCardSchema = z.object({
	card: z.literal("compare"),
	title,
	runs: z.array(runId).min(1).max(5),
	metric,
	from_step: z.number().int().min(0).optional(),
	mark: z
		.object({
			step: z.number().int().min(0),
			label: z.string().trim().min(1).max(60).optional(),
		})
		.optional(),
});

export const seedsCardSchema = z
	.object({
		card: z.literal("seeds"),
		title,
		experiment: z.uuid().optional(),
		runs: z.array(runId).min(2).max(24).optional(),
		metric,
	})
	.refine(({ experiment, runs }) => !experiment !== !runs, {
		message: "Give an experiment or a list of runs",
	});

export const planCardSchema = z.object({
	card: z.literal("plan"),
	title,
	runs: z.array(runId).min(1).max(4),
	seeds: z.number().int().min(1).max(MAX_PLANNED_SEEDS).default(2),
	args: z
		.record(
			z.string().regex(/^--?[a-z][\w.-]*$/i),
			z.union([z.string().max(200), z.number()]).transform(String),
		)
		.default({}),
});

export const answerChanges = ["worse", "better", "same"] as const;
export type AnswerChange = (typeof answerChanges)[number];

export const answersCardSchema = z.object({
	card: z.literal("answers"),
	title,
	run: runId,
	against: runId,
	show: z.enum([...answerChanges, "all"]).optional(),
	/** The training data, to look for examples like a wrong answer. */
	dataset: z.string().trim().min(1).max(1024).optional(),
});

export const datasetCardSchema = z.object({
	card: z.literal("dataset"),
	title,
	file: z.string().trim().min(1).max(1024),
	validation: z.string().trim().min(1).max(1024).optional(),
	max_tokens: z.number().int().min(1).max(1_000_000).optional(),
	search: z.string().trim().max(200).optional(),
});

export const chatCardSchema = z.union([
	compareCardSchema,
	seedsCardSchema,
	planCardSchema,
	answersCardSchema,
	datasetCardSchema,
]);

export type CompareCard = z.output<typeof compareCardSchema>;
export type SeedsCard = z.output<typeof seedsCardSchema>;
export type PlanCard = z.output<typeof planCardSchema>;
export type AnswersCard = z.output<typeof answersCardSchema>;
export type DatasetCard = z.output<typeof datasetCardSchema>;
export type ChatCard = z.output<typeof chatCardSchema>;

/** Null for a block that is not a card, so the chat can show its code. */
export function parseChatCard(text: string): ChatCard | null {
	try {
		return chatCardSchema.safeParse(JSON.parse(text)).data ?? null;
	} catch {
		return null;
	}
}
