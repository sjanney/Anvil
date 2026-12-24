import { join } from "node:path";
import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import { dialog } from "electron";
import { ANVIL_BACKEND_PORT } from "shared/anvil-backend";
import {
	AnvilBackendError,
	type AnvilBackendFailure,
	startAnvilBackend,
} from "./anvil-backend";
import { installAnvilLocalSession } from "./anvil-local-session";
import { ANVIL_DATA_DIR } from "./app-environment";

const LOG_FILE = join(ANVIL_DATA_DIR, "backend.log");

function explain(reason: AnvilBackendFailure): string {
	if (reason === "in-use") {
		return i18n._(
			msg({
				message:
					"Another copy of Anvil is using your data. Quit it, then try again.",
			}),
		);
	}
	if (reason === "port-busy") {
		return i18n._(
			msg({
				message: `Another app is using port ${ANVIL_BACKEND_PORT}. Quit it, then try again.`,
			}),
		);
	}
	return i18n._(msg({ message: `Details are in ${LOG_FILE}` }));
}

async function askToTryAgain(
	message: string,
	reason: AnvilBackendFailure,
): Promise<boolean> {
	const { response } = await dialog.showMessageBox({
		type: "error",
		message,
		detail: explain(reason),
		buttons: [
			i18n._(msg({ message: "Try again" })),
			i18n._(msg({ message: "Quit" })),
		],
		defaultId: 0,
		cancelId: 1,
	});
	return response === 0;
}

const defaultDeps = {
	start: startAnvilBackend,
	install: installAnvilLocalSession,
	askAfterFailedStart: (reason: AnvilBackendFailure) =>
		askToTryAgain(i18n._(msg({ message: "Anvil could not start" })), reason),
	askAfterStop: (reason: AnvilBackendFailure) =>
		askToTryAgain(i18n._(msg({ message: "Anvil stopped working" })), reason),
};

/** Starts the backend and signs in to it. False when the user chose to quit. */
export async function openLocalBackend(
	quit: () => void,
	deps: typeof defaultDeps = defaultDeps,
): Promise<boolean> {
	const start = () =>
		deps.start({
			binary: join(process.resourcesPath, "resources/backend", "anvil-backend"),
			dataDir: ANVIL_DATA_DIR,
			port: ANVIL_BACKEND_PORT,
			logFile: LOG_FILE,
			onGaveUp: async (reason) => {
				const isWanted = await deps.askAfterStop(reason);
				if (!isWanted) quit();
				return isWanted;
			},
		});
	while (true) {
		let backend: Awaited<ReturnType<typeof start>> | undefined;
		try {
			backend = await start();
			await deps.install(backend.session);
			return true;
		} catch (error) {
			console.error("[main] The local backend did not start:", error);
			// The next try needs the data folder and the port of this one.
			await backend?.stop();
			const reason =
				error instanceof AnvilBackendError ? error.reason : "error";
			if (!(await deps.askAfterFailedStart(reason))) return false;
		}
	}
}
