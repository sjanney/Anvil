import { writeFile } from "node:fs/promises";
import { BrowserWindow } from "electron";

const EVERY_MS = 1000;

/**
 * Writes what the window shows to a folder, and quits on SIGUSR2. A packaged app has no
 * debug port, so scripts/smoke-app.ts reads this to know that the app really opened.
 */
export function startSmokeReport(folder: string | undefined, quit: () => void) {
	// Never from the data of the user: a test always brings its own.
	if (!folder || !process.env.ANVIL_LOCAL_DATA_DIR) return;
	process.once("SIGUSR2", quit);
	const report = async () => {
		const [window] = BrowserWindow.getAllWindows();
		if (!window) return;
		const text = await window.webContents.executeJavaScript(
			"document.body.innerText",
		);
		const image = await window.webContents.capturePage();
		await writeFile(`${folder}/window.png`, image.toPNG());
		await writeFile(`${folder}/window.txt`, String(text));
	};
	const next = () =>
		setTimeout(() => {
			report()
				.catch((error) => console.error("[smoke-report]", error))
				.finally(next);
		}, EVERY_MS).unref();
	next();
}
