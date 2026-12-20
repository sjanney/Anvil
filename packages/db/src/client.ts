import { neon, Pool, type PoolClient } from "@neondatabase/serverless";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/neon-http";
import { drizzle as drizzleWs } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { anvilPgliteDir, getAnvilPglite } from "./anvil-pglite";

import { env } from "./env";
import { configureLocalProxy, isLocalProxy } from "./local-proxy";
import * as schema from "./schema";

config({ path: ".env", quiet: true });

if (isLocalProxy(env.DATABASE_URL)) {
	configureLocalProxy();
}

const sql = neon(env.DATABASE_URL);

// ANVIL: local mode keeps the database in an embedded PGlite instead of Neon.
const pgliteDir = anvilPgliteDir();
const pgliteDb = pgliteDir
	? drizzlePglite({
			client: getAnvilPglite(pgliteDir),
			schema,
			casing: "snake_case",
		})
	: null;

export const db =
	(pgliteDb as unknown as ReturnType<typeof drizzleNeonHttp>) ??
	drizzleNeonHttp();

function drizzleNeonHttp() {
	return drizzle({ client: sql, schema, casing: "snake_case" });
}

const pool = new Pool({ connectionString: env.DATABASE_URL });

// node-postgres emits a dropped connection as an "error" event; with no listener it
// crashes the process. The pending query or transaction still rejects with it.
// Log the message only: the error object holds the whole client.
const logConnectionError = (error: unknown) =>
	console.warn(
		"[db] pooled connection error",
		error instanceof Error ? error.message : String(error),
	);
pool.on("error", logConnectionError);
pool.on("connect", (client: PoolClient) =>
	client.on("error", logConnectionError),
);

export const dbWs =
	(pgliteDb as unknown as ReturnType<typeof drizzleNeonWs>) ?? drizzleNeonWs();

function drizzleNeonWs() {
	return drizzleWs({ client: pool, schema, casing: "snake_case" });
}
