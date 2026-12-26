import { z } from "zod";

const tagSchema = z
	.string()
	.trim()
	.min(1)
	.max(40)
	.regex(/^[^,]*$/, "A tag has no comma");

/** How a person or an agent finds a run again. None of it changes the run. */
export const runLabelsSchema = z.object({
	name: z.string().trim().min(1).max(120).optional().describe("New name"),
	tags: z
		.array(tagSchema)
		.max(20)
		.transform(uniqueTags)
		.optional()
		.describe("All tags of the run. They replace the tags that it has"),
	pinned: z
		.boolean()
		.optional()
		.describe("Keep the run at the top of the list"),
	archived: z
		.boolean()
		.optional()
		.describe("Hide an ended run from the list. Its files stay"),
});

export type RunLabels = z.output<typeof runLabelsSchema>;

/** Splits `support, rank 16` into tags. */
export const parseTags = (text: string) =>
	uniqueTags(
		text
			.split(",")
			.map((tag) => tag.trim())
			.filter(Boolean),
	);

function uniqueTags(tags: string[]) {
	const seen = new Set<string>();
	return tags.filter((tag) => {
		const key = tag.toLowerCase();
		return !seen.has(key) && seen.add(key);
	});
}
