import { PGlite, type PGliteOptions } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { readMigrationFiles } from "drizzle-orm/migrator";

const INSTANCE = Symbol.for("anvil.pglite");
type GlobalWithPglite = typeof globalThis & { [INSTANCE]?: PGlite };

/** PGlite's own files, for a build where they are not next to its code. */
export interface AnvilPgliteAssets {
	runtime: Pick<
		PGliteOptions,
		"pgliteWasmModule" | "initdbWasmModule" | "fsBundle"
	>;
	extensions: { pg_trgm: URL; unaccent: URL };
}

function extensionFrom(name: string, bundlePath: URL) {
	return { name, setup: async () => ({ bundlePath }) };
}

/** Set by the Anvil local server: the folder that holds the embedded database. */
export function anvilPgliteDir(): string | undefined {
	return process.env.ANVIL_PGLITE_DIR?.trim() || undefined;
}

/** One database per process: PGlite holds the data folder open and allows one connection. */
export function getAnvilPglite(
	dataDir: string,
	assets?: AnvilPgliteAssets,
): PGlite {
	const store = globalThis as GlobalWithPglite;
	store[INSTANCE] ??= new PGlite(dataDir, {
		extensions: assets
			? {
					pg_trgm: extensionFrom("pg_trgm", assets.extensions.pg_trgm),
					unaccent: extensionFrom("unaccent", assets.extensions.unaccent),
				}
			: { pg_trgm, unaccent },
		...assets?.runtime,
	});
	return store[INSTANCE];
}

/**
 * Applies the migrations not yet recorded, each in its own transaction, and
 * records them where drizzle-kit does. drizzle's own PGlite migrator sends each
 * chunk as one prepared statement, and some upstream chunks hold several.
 */
export async function migrateAnvilPglite(
	client: PGlite,
	migrationsFolder: string,
): Promise<number> {
	await client.exec(`
		CREATE SCHEMA IF NOT EXISTS drizzle;
		CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
			id SERIAL PRIMARY KEY,
			hash text NOT NULL,
			created_at bigint
		);
	`);
	const last = await client.query<{ created_at: string | null }>(
		"SELECT created_at FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1",
	);
	const lastApplied = Number(last.rows[0]?.created_at ?? 0);
	const pending = readMigrationFiles({ migrationsFolder }).filter(
		(migration) => migration.folderMillis > lastApplied,
	);
	for (const migration of pending) {
		await client.transaction(async (tx) => {
			for (const statement of migration.sql) {
				if (statement.trim()) await tx.exec(statement);
			}
			await tx.query(
				"INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ($1, $2)",
				[migration.hash, migration.folderMillis],
			);
		});
	}
	return pending.length;
}
