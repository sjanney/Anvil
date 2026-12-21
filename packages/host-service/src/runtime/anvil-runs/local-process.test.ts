import { expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { startRunProcess } from "./local-process";

function start(script: string) {
	return startRunProcess(
		{
			version: 1,
			name: "run",
			command: "sh",
			args: ["-c", script],
			gpuIds: [],
		},
		tmpdir(),
		tmpdir(),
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
