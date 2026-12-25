import { expect, test } from "bun:test";
import { setupFailure, waitForSetup } from "./wait-for-setup";

const status = {
	state: "running" as const,
	problem: null,
	detail: "Downloading torch",
	isReady: false,
};

test("waits until the setup ends, then says what to do", async () => {
	const answers = [
		status,
		status,
		{ ...status, state: "failed" as const, problem: "disk-full" as const },
	];
	const ended = await waitForSetup(
		async () => answers.shift() ?? status,
		async () => {},
	);
	expect(setupFailure(ended)?.[0]).toBe("The disk is full");
	expect(setupFailure({ ...status, state: "done", isReady: true })).toBeNull();
});
