import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { AnvilTestSets, testSetInput } from "./test-sets";

function setup() {
	const db = drizzle(new Database(":memory:"), { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	return new AnvilTestSets(db as unknown as HostDb);
}

const math = (expected: string, name = "math") =>
	testSetInput.parse({
		name,
		scoring: "number",
		examples: [{ prompt: "2 + 2", expected }],
	});

test("each change is a new version, and the old one stays", () => {
	const sets = setup();
	expect(sets.save(math("4"))).toEqual({
		name: "math",
		version: 1,
		isNew: true,
	});
	expect(sets.save(math("4"))).toMatchObject({ version: 1, isNew: false });
	expect(sets.save(math("four"))).toMatchObject({ version: 2, isNew: true });
	expect(sets.save(math("4", "other"))).toMatchObject({ version: 1 });

	expect(sets.get("math").examples).toEqual(math("four").examples);
	expect(sets.get("math@1").examples).toEqual(math("4").examples);
	expect(() => sets.get("math@3")).toThrow("no test set");
	expect(sets.list()).toMatchObject([
		{ name: "other", version: 1, count: 1, scoring: "number" },
		{ name: "math", version: 2 },
		{ name: "math", version: 1 },
	]);
	expect(sets.list()[0]).not.toHaveProperty("examples");

	expect(sets.remove("math")).toBe(true);
	expect(sets.remove("math")).toBe(false);
	expect(sets.list()).toHaveLength(1);
});

test("a name cannot look like a version", () => {
	expect(testSetInput.safeParse({ ...math("4"), name: "math@2" }).success).toBe(
		false,
	);
});
