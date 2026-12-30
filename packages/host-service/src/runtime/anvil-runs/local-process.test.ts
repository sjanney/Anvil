import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startRunProcess } from "./local-process";

function start(script: string, outputDir = tmpdir()) {
	return startRunProcess(
		{
			version: 1,
			name: "run",
			command: "sh",
			args: ["-c", script],
			gpuIds: [],
		},
		tmpdir(),
		outputDir,
	);
}

test("reports the signal that stopped the training process", async () => {
	const child = start("kill -9 $$");
	let output = "";
	child.stderr.on("data", (chunk) => {
		output += chunk;
	});
	const code = await new Promise((resolve) => child.once("close", resolve));
	expect(code).toBe(137);
	expect(output).toContain("SIGKILL");
});

for (const signal of ["SIGINT", "SIGHUP"] as const) {
	test(`stops the training process when the supervisor gets ${signal}`, async () => {
		const child = start("echo $$; exec sleep 30");
		const pid = await new Promise<number>((resolve) =>
			child.stdout.once("data", (chunk) => resolve(Number(chunk))),
		);
		child.kill(signal);
		await new Promise((resolve) => child.once("close", resolve));
		expect(() => process.kill(pid, 0)).toThrow();
	});
}

test("the script can still print and save after the host is gone", async () => {
	const output = mkdtempSync(join(tmpdir(), "anvil-run-"));
	try {
		const child = start(
			`trap 'echo saving || exit 1; touch "$ANVIL_RUN_DIR/saved"; exit 0' TERM; echo ready; while :; do sleep 0.1; done`,
			output,
		);
		await new Promise((resolve) => child.stdout.once("data", resolve));
		child.stdout.destroy();
		child.stderr.destroy();
		child.stdin.end();
		await new Promise((resolve) => child.once("close", resolve));
		expect(existsSync(join(output, "saved"))).toBe(true);
	} finally {
		rmSync(output, { recursive: true, force: true });
	}
});
