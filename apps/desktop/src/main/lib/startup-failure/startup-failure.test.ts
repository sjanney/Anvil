import { expect, test } from "bun:test";
import { reportStartupFailure } from "./startup-failure";

function harness(hasWindow: boolean, show = async () => {}) {
	const calls: string[] = [];
	return {
		calls,
		deps: {
			hasWindow: () => hasWindow,
			log: () => void calls.push("log"),
			show: () => {
				calls.push("show");
				return show();
			},
			exit: () => void calls.push("exit"),
		},
	};
}

test("shows the error and exits when no window opened", async () => {
	const { calls, deps } = harness(false);
	await reportStartupFailure(new Error("no"), deps);
	expect(calls).toEqual(["log", "show", "exit"]);
});

test("exits also when the dialog fails", async () => {
	const { calls, deps } = harness(false, () => Promise.reject(new Error("no")));
	await expect(reportStartupFailure(new Error("no"), deps)).rejects.toThrow();
	expect(calls).toEqual(["log", "show", "exit"]);
});

test("keeps an app that already has a window", async () => {
	const { calls, deps } = harness(true);
	await reportStartupFailure(new Error("no"), deps);
	expect(calls).toEqual(["log"]);
});
