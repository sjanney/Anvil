import { homedir } from "node:os";
import path from "node:path";
import { developmentDesktop, launchDesktop } from "./desktop";
import { withLocalBackend } from "./local-backend";
import { scanRoutes } from "./route-table";
import { startupProblem } from "./startup-problem";

const port = Number(process.env.ANVIL_LOCAL_PORT ?? 4791);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
	throw new Error("ANVIL_LOCAL_PORT must be a TCP port between 1 and 65535");
}

const dataDir = path.resolve(
	process.env.ANVIL_LOCAL_DATA_DIR?.trim() ||
		path.join(homedir(), ".anvil", "local"),
);
const desktop = process.argv.includes("--desktop")
	? await developmentDesktop(dataDir)
	: null;
const allowedOrigins = (process.env.ANVIL_LOCAL_ALLOWED_ORIGINS ?? "")
	.split(",")
	.map((origin) => origin.trim())
	.filter(Boolean);
if (desktop) allowedOrigins.push(...desktop.origins);

await withLocalBackend(
	{
		port,
		dataDir,
		migrationsFolder: path.resolve(
			import.meta.dir,
			"../../../packages/db/drizzle",
		),
		routes: scanRoutes(path.resolve(import.meta.dir, "../../api/src/app")),
		allowedOrigins,
	},
	async ({ apiUrl, createSession }) => {
		if (desktop) {
			process.exitCode = await launchDesktop(
				desktop,
				apiUrl,
				await createSession(),
			);
			return;
		}
		await new Promise<void>((resolve) => {
			process.once("SIGINT", () => resolve());
			process.once("SIGTERM", () => resolve());
		});
	},
).catch((error: unknown) => {
	const problem = startupProblem(error, { port, dataDir });
	if (!problem) throw error;
	console.error(`[anvil-local] ${problem}`);
	process.exit(1);
});
