import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { lock } from "proper-lockfile";
import { developmentDesktop, launchDesktop } from "./desktop";
import { buildLocalEnv, localApiUrl } from "./local-env";
import { scanRoutes } from "./route-table";
import { startLocalServer } from "./server";

const port = Number(process.env.ANVIL_LOCAL_PORT ?? 4791);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
	throw new Error("ANVIL_LOCAL_PORT must be a TCP port between 1 and 65535");
}

const dataDir = path.resolve(
	process.env.ANVIL_LOCAL_DATA_DIR?.trim() ||
		path.join(homedir(), ".anvil", "local"),
);
const desktop = process.argv.includes("--desktop")
	? developmentDesktop(dataDir)
	: null;
const allowedOrigins = (process.env.ANVIL_LOCAL_ALLOWED_ORIGINS ?? "")
	.split(",")
	.map((origin) => origin.trim())
	.filter(Boolean);
if (desktop) allowedOrigins.push(...desktop.origins);

const apiAppDir = path.resolve(import.meta.dir, "../../api/src/app");
await mkdir(dataDir, { recursive: true, mode: 0o700 });
const unlock = await lock(dataDir);
try {
	const localEnv = buildLocalEnv({
		dataDir,
		port,
		desktopOrigins: allowedOrigins,
	});
	Object.assign(process.env, localEnv, { NODE_ENV: "production" });

	const { getAnvilPglite, migrateAnvilPglite } = await import(
		"@superset/db/anvil-pglite"
	);
	const database = getAnvilPglite(localEnv.ANVIL_PGLITE_DIR);
	try {
		const applied = await migrateAnvilPglite(
			database,
			path.resolve(import.meta.dir, "../../../packages/db/drizzle"),
		);
		if (applied) console.log(`[anvil-local] applied ${applied} migrations`);

		const [{ auth }, { db }, { createLocalSession, ensureLocalAccount }] =
			await Promise.all([
				import("@superset/auth/server"),
				import("@superset/db/client"),
				import("./local-account"),
			]);
		const password = localEnv.LOCAL_SESSION_SECRET;
		const account = { auth, db, password };
		await ensureLocalAccount(account);

		const createSession = () => createLocalSession(account);
		const apiUrl = localApiUrl(port);
		const server = startLocalServer({
			port,
			routes: scanRoutes(apiAppDir),
			allowedOrigins: [...allowedOrigins, apiUrl],
			sessionSecret: password,
			createSession,
		});
		console.log(`[anvil-local] ready on ${apiUrl} (data in ${dataDir})`);

		try {
			if (desktop) {
				process.exitCode = await launchDesktop(
					desktop,
					apiUrl,
					await createSession(),
				);
			} else {
				await new Promise<void>((resolve) => {
					process.once("SIGINT", () => resolve());
					process.once("SIGTERM", () => resolve());
				});
			}
		} finally {
			await server.stop(true);
		}
	} finally {
		await database.close();
	}
} finally {
	await unlock();
}
