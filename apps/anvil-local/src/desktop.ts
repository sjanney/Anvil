import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { freePort } from "./free-port";
import type { LocalSession } from "./local-account";

const DESKTOP_DIR = path.resolve(import.meta.dir, "../../desktop");

const FIRST_WINDOW_PORT = 5173;

export async function developmentDesktop(dataDir: string) {
	const vitePort =
		process.env.DESKTOP_VITE_PORT || String(await freePort(FIRST_WINDOW_PORT));
	return {
		origins: [`http://localhost:${vitePort}`, `http://127.0.0.1:${vitePort}`],
		env: {
			...process.env,
			ELECTRON_RUN_AS_NODE: "",
			DESKTOP_VITE_PORT: vitePort,
			SUPERSET_HOME_DIR: path.join(dataDir, "desktop"),
			PARADEV_HOME_DIR: path.join(dataDir, "desktop"),
		},
	};
}

export async function launchDesktop(
	desktop: Awaited<ReturnType<typeof developmentDesktop>>,
	apiUrl: string,
	session: LocalSession,
): Promise<number> {
	const directory = await mkdtemp(path.join(tmpdir(), "anvil-desktop-"));
	const sessionFile = path.join(directory, "session.json");
	try {
		await writeFile(sessionFile, JSON.stringify(session), { mode: 0o600 });
		const child = Bun.spawn(["bun", "run", "dev"], {
			cwd: DESKTOP_DIR,
			env: {
				...desktop.env,
				ANVIL_LOCAL: "1",
				ANVIL_LOCAL_DESKTOP_SESSION: sessionFile,
				NEXT_PUBLIC_API_URL: apiUrl,
				NEXT_PUBLIC_WEB_URL: apiUrl,
				RELAY_URL: apiUrl,
				REALTIME_URL: apiUrl,
				NEXT_PUBLIC_POSTHOG_KEY: "",
				SENTRY_DSN_DESKTOP: "",
				SENTRY_DSN_HOST_SERVICE: "",
				SENTRY_AUTH_TOKEN: "",
			},
			stdio: ["inherit", "inherit", "inherit"],
		});
		const stop = () => child.kill("SIGTERM");
		process.on("SIGINT", stop);
		process.on("SIGTERM", stop);
		try {
			return await child.exited;
		} finally {
			process.off("SIGINT", stop);
			process.off("SIGTERM", stop);
		}
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}
