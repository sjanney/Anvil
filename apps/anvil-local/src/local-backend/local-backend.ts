import { mkdir } from "node:fs/promises";
import type { AnvilPgliteAssets } from "@superset/db/anvil-pglite";
import { lock } from "proper-lockfile";
import type { LocalSession } from "../local-account";
import { buildLocalEnv, localApiUrl } from "../local-env";
import type { RouteEntry } from "../route-table";
import { startLocalServer } from "../server";

export interface LocalBackendOptions {
	port: number;
	dataDir: string;
	migrationsFolder: string;
	routes: RouteEntry[];
	allowedOrigins: string[];
	/** The origin of a packaged app window, which is not an http origin. */
	appOrigin?: string;
	loadRoute?: (file: string) => Promise<Record<string, unknown>>;
	loadPgliteAssets?: () => Promise<AnvilPgliteAssets>;
	lockRetries?: number;
}

/** Runs the local API for as long as `use` takes, then closes the database. */
export async function withLocalBackend<T>(
	options: LocalBackendOptions,
	use: (backend: {
		apiUrl: string;
		createSession: () => Promise<LocalSession>;
	}) => Promise<T>,
): Promise<T> {
	const { port, dataDir, allowedOrigins } = options;
	await mkdir(dataDir, { recursive: true, mode: 0o700 });
	const unlock = await lock(dataDir, {
		retries: {
			retries: options.lockRetries ?? 0,
			minTimeout: 1000,
			maxTimeout: 1000,
		},
	});
	try {
		const localEnv = buildLocalEnv({
			dataDir,
			port,
			desktopOrigins: allowedOrigins,
			appOrigin: options.appOrigin,
		});
		Object.assign(process.env, localEnv, { NODE_ENV: "production" });

		const { getAnvilPglite, migrateAnvilPglite } = await import(
			"@superset/db/anvil-pglite"
		);
		const database = getAnvilPglite(
			localEnv.ANVIL_PGLITE_DIR,
			await options.loadPgliteAssets?.(),
		);
		try {
			const applied = await migrateAnvilPglite(
				database,
				options.migrationsFolder,
			);
			if (applied) console.log(`[anvil-local] applied ${applied} migrations`);

			const [{ auth }, { db }, { createLocalSession, ensureLocalAccount }] =
				await Promise.all([
					import("@superset/auth/server"),
					import("@superset/db/client"),
					import("../local-account"),
				]);
			const password = localEnv.LOCAL_SESSION_SECRET;
			const account = { auth, db, password };
			await ensureLocalAccount(account);

			const createSession = () => createLocalSession(account);
			const apiUrl = localApiUrl(port);
			const server = startLocalServer({
				port,
				routes: options.routes,
				loadRoute: options.loadRoute,
				allowedOrigins: [
					...allowedOrigins,
					apiUrl,
					...(options.appOrigin ? [options.appOrigin] : []),
				],
				sessionSecret: password,
				createSession,
			});
			console.log(`[anvil-local] ready on ${apiUrl} (data in ${dataDir})`);
			try {
				return await use({ apiUrl, createSession });
			} finally {
				await server.stop(true);
			}
		} finally {
			await database.close();
		}
	} finally {
		await unlock();
	}
}
