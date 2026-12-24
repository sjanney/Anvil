import { expect, test } from "bun:test";
import path from "node:path";

test("a process that hangs on close exits when its app closes", async () => {
	const child = Bun.spawn(
		[
			process.execPath,
			"-e",
			`import { exitWhenCloseHangs } from ${JSON.stringify(path.join(import.meta.dir, "exit-deadline.ts"))};
			const appClosed = new Promise((resolve) => process.stdin.on("end", resolve).resume());
			void exitWhenCloseHangs(appClosed, process.exit, 1);
			setInterval(() => {}, 1000);`,
		],
		{ stdin: "pipe", stderr: "ignore" },
	);
	child.stdin.end();
	expect(await child.exited).toBe(1);
});
