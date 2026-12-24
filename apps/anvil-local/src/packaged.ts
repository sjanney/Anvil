import { loadRoute, routes } from "anvil:routes";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { exitWhenCloseHangs } from "./exit-deadline";
import { withLocalBackend } from "./local-backend";
import { reportToApp } from "./packaged-report";

// The app closes this pipe when it exits, also when it crashes.
const appClosed = new Promise<void>((resolve) => {
	process.stdin
		.on("end", resolve)
		.on("error", () => resolve())
		.resume();
	process.once("SIGTERM", () => resolve());
	process.once("SIGINT", () => resolve());
});
void exitWhenCloseHangs(appClosed, (code) => process.exit(code));

const resources = path.dirname(process.execPath);
const pglite = (file: string) => path.join(resources, "pglite", file);

try {
	const dataDir = process.env.ANVIL_LOCAL_DATA_DIR;
	const port = Number(process.env.ANVIL_LOCAL_PORT);
	if (!dataDir || !Number.isInteger(port)) {
		throw new Error("ANVIL_LOCAL_DATA_DIR and ANVIL_LOCAL_PORT are required");
	}
	await withLocalBackend(
		{
			port,
			dataDir,
			migrationsFolder: path.join(resources, "migrations"),
			routes,
			loadRoute,
			allowedOrigins: [],
			appOrigin: "file://",
			// A crash leaves a lock that proper-lockfile calls stale after 10 s.
			lockRetries: 12,
			loadPgliteAssets: async () => ({
				runtime: {
					pgliteWasmModule: await WebAssembly.compile(
						await readFile(pglite("pglite.wasm")),
					),
					initdbWasmModule: await WebAssembly.compile(
						await readFile(pglite("initdb.wasm")),
					),
					fsBundle: new Blob([await readFile(pglite("pglite.data"))]),
				},
				extensions: {
					pg_trgm: pathToFileURL(pglite("pg_trgm.tar.gz")),
					unaccent: pathToFileURL(pglite("unaccent.tar.gz")),
				},
			}),
		},
		async ({ createSession }) => {
			reportToApp({ type: "ready", session: await createSession() });
			await appClosed;
		},
	);
	process.exit(0);
} catch (error) {
	console.error("[anvil-local] failed:", error);
	const code = (error as { code?: string }).code;
	reportToApp({
		type: "failed",
		reason:
			code === "ELOCKED"
				? "in-use"
				: code === "EADDRINUSE"
					? "port-busy"
					: "error",
	});
	process.exit(1);
}
