import { isDeepStrictEqual } from "node:util";
import { and, desc, eq, getTableColumns, sql } from "drizzle-orm";
import { z } from "zod";
import { anvilExperiments, anvilTestSets, type HostDb } from "../../db";
import { evaluationInput } from "./local-model";
import { TrainingError } from "./training-error";

/** A name, or a name with a version, such as `math@2`. */
export const testSetRef = z.string().trim().min(1).max(120);

export const testSetInput = evaluationInput
	.pick({ scoring: true, maxTokens: true, examples: true })
	.extend({
		name: z
			.string()
			.trim()
			.min(1)
			.max(100)
			.regex(/^[^@\p{Cc}]+$/u, "A name cannot have an @ or a line break."),
	});

const { examples: _, ...summary } = getTableColumns(anvilTestSets);

export class AnvilTestSets {
	constructor(private readonly db: HostDb) {}

	/** Every version of every set, the newest first, without the examples. */
	list() {
		return this.db
			.select({
				...summary,
				count: sql<number>`json_array_length(${anvilTestSets.examples})`,
			})
			.from(anvilTestSets)
			.orderBy(desc(anvilTestSets.id))
			.all();
	}

	/** The version that `ref` names, or the newest one. */
	get(ref: string) {
		const found = this.find(ref);
		if (!found)
			throw new TrainingError(
				"NOT_FOUND",
				`There is no test set ${JSON.stringify(ref)}.`,
			);
		return found;
	}

	/** Saves a new version, unless the newest one is the same. */
	save(input: z.output<typeof testSetInput>) {
		const { name, scoring, examples, maxTokens = null } = input;
		const last = this.find(name);
		if (
			last &&
			isDeepStrictEqual(
				[last.scoring, last.maxTokens, last.examples],
				[scoring, maxTokens, examples],
			)
		)
			return { name, version: last.version, isNew: false };
		const version = (last?.version ?? 0) + 1;
		this.db
			.insert(anvilTestSets)
			.values({
				name,
				version,
				scoring,
				maxTokens,
				examples,
				createdAt: Date.now(),
			})
			.run();
		return { name, version, isNew: true };
	}

	/** Removes all versions. The runs that used them keep their own copy. */
	remove(name: string) {
		const judges = this.db
			.select({ testSet: anvilExperiments.testSet })
			.from(anvilExperiments)
			.where(eq(anvilExperiments.status, "active"))
			.all();
		if (judges.some(({ testSet }) => testSet?.split("@")[0] === name))
			throw new TrainingError(
				"CONFLICT",
				"An active experiment uses this test set.",
			);
		return (
			this.db
				.delete(anvilTestSets)
				.where(eq(anvilTestSets.name, name))
				.returning({ id: anvilTestSets.id })
				.all().length > 0
		);
	}

	private find(ref: string) {
		const [name = "", version] = ref.split("@");
		return this.db
			.select()
			.from(anvilTestSets)
			.where(
				and(
					eq(anvilTestSets.name, name.trim()),
					version === undefined
						? undefined
						: eq(anvilTestSets.version, Number(version)),
				),
			)
			.orderBy(desc(anvilTestSets.version))
			.limit(1)
			.get();
	}
}
