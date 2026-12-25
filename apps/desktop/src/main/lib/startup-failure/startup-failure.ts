import { msg } from "@lingui/core/macro";
import { i18n } from "@superset/i18n";
import { app, BrowserWindow, dialog } from "electron";
import log from "electron-log/main";

const defaultDeps = {
	hasWindow: () => BrowserWindow.getAllWindows().length > 0,
	log: (error: unknown) => log.error("[main] Startup failed:", error),
	show: async () => {
		// The name is part of the translated text.
		const LOG_FILE = log.transports.file.getFile().path;
		await dialog.showMessageBox({
			type: "error",
			message: i18n._(msg({ message: "Anvil could not start" })),
			detail: i18n._(msg({ message: `Details are in ${LOG_FILE}` })),
			buttons: [i18n._(msg({ message: "Quit" }))],
		});
	},
	exit: () => app.exit(1),
};

/** Without a window nobody can use or quit the app, so it says so and ends. */
export async function reportStartupFailure(
	error: unknown,
	deps: typeof defaultDeps = defaultDeps,
): Promise<void> {
	deps.log(error);
	if (deps.hasWindow()) return;
	try {
		await deps.show();
	} finally {
		deps.exit();
	}
}
