import { expect, test } from "bun:test";
import { runArguments } from "./runArguments";

test("names each setting and keeps loose values together", () => {
	expect([
		...runArguments([
			"-u",
			"train.py",
			"--rank",
			"16",
			"--lr=2e-4",
			"--shift",
			"-1",
			"--resume",
		]),
	]).toEqual([
		[null, "train.py"],
		["--rank", "16"],
		["--lr", "2e-4"],
		["--shift", "-1"],
		["--resume", ""],
	]);
});

test("shows an inline script as a short mark that follows its content", () => {
	const mark = (script: string) => runArguments(["-c", script]).get("-c");
	const script = "print(1)\n".repeat(50);
	expect(mark(script)).toMatch(/^#[0-9a-f]{8}$/);
	expect(mark(`${script}#`)).not.toBe(mark(script));
});
