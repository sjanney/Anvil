import { describe, expect, test } from "bun:test";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { migrateAnvilPglite } from "./anvil-pglite";

const MIGRATIONS = path.join(import.meta.dir, "../../drizzle");

describe("migrateAnvilPglite", () => {
	test("applies every upstream migration once", async () => {
		const client = new PGlite({ extensions: { pg_trgm, unaccent } });
		const applied = await migrateAnvilPglite(client, MIGRATIONS);
		expect(applied).toBeGreaterThan(200);
		expect(await migrateAnvilPglite(client, MIGRATIONS)).toBe(0);
		const users = await client.query(
			"SELECT count(*)::int AS n FROM auth.users",
		);
		expect(users.rows).toEqual([{ n: 0 }]);
		await client.close();
	});
});
