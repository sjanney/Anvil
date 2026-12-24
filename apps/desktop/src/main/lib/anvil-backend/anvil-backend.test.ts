import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startAnvilBackend } from "./anvil-backend";

const dir = mkdtempSync(join(tmpdir(), "anvil-backend-test-"));
const started: Array<{ stop: () => void }> = [];
afterEach(() => {
	for (const backend of started.splice(0)) backend.stop();
});
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));

const session = {
	token: "token",
	expiresAt: "2030-01-01T00:00:00.000Z",
	organizationId: "7b0f3c1e-6f0a-4c59-9d5e-0d7a1f3f8a11",
};

async function start(name: string, script: string) {
	const logFile = join(dir, `${name}.log`);
	const backend = await startAnvilBackend({
		binary: process.execPath,
		args: ["-e", script],
		dataDir: dir,
		port: 1,
		logFile,
		restartDelayMs: 1,
	});
	started.push(backend);
	return { backend, logFile };
}

const ready = `require("fs").writeSync(3, ${JSON.stringify(
	`${JSON.stringify({ type: "ready", session })}\n`,
)});`;

describe("startAnvilBackend", () => {
	test("returns the session that the backend reports", async () => {
		const { backend } = await start("ready", `${ready} process.stdin.resume()`);
		expect(backend.session).toEqual(session);
	});

	test("passes on why the backend did not start", async () => {
		const report = JSON.stringify({ type: "failed", reason: "port-busy" });
		await expect(
			start("busy", `require("fs").writeSync(3, '${report}\\n')`),
		).rejects.toMatchObject({ reason: "port-busy" });
	});

	test("fails when the backend exits without a report", async () => {
		await expect(start("silent", "process.exit(2)")).rejects.toMatchObject({
			reason: "error",
		});
	});

	test("starts the backend again when it stops", async () => {
		const { logFile } = await start("restart", `console.log("up"); ${ready}`);
		const launches = () => readFileSync(logFile, "utf8").split("up").length - 1;
		while (launches() < 2) await Bun.sleep(5);
		expect(launches()).toBeGreaterThanOrEqual(2);
	});

	test("asks once it gave up, and starts again when wanted", async () => {
		const logFile = join(dir, "gave-up.log");
		const launches = () => readFileSync(logFile, "utf8").split("up").length - 1;
		const secondAsk = Promise.withResolvers<number>();
		let asked = 0;
		const backend = await startAnvilBackend({
			binary: process.execPath,
			args: ["-e", `console.log("up"); ${ready}`],
			dataDir: dir,
			port: 1,
			logFile,
			restartDelayMs: 0,
			onGaveUp: async (reason) => {
				expect(reason).toBe("error");
				asked += 1;
				if (asked === 1) return true;
				secondAsk.resolve(launches());
				return false;
			},
		});
		started.push(backend);
		expect(await secondAsk.promise).toBe(11);
	});

	test("stop waits until the backend is gone", async () => {
		const { backend, logFile } = await start(
			"stop",
			`process.on("SIGTERM", () => { console.log("closed"); process.exit(0); });
			process.stdin.resume(); ${ready}`,
		);
		await backend.stop();
		expect(readFileSync(logFile, "utf8")).toContain("closed");
	});
});
