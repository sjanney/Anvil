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
		["-u", ""],
		[null, "train.py"],
		["--rank", "16"],
		["--lr", "2e-4"],
		["--shift", "-1"],
		["--resume", ""],
	]);
});
