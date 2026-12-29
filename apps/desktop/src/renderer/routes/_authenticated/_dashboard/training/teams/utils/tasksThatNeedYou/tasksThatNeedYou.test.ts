import { expect, test } from "bun:test";
import type { TeamTask } from "../../types";
import { tasksThatNeedYou } from "./tasksThatNeedYou";

const task = (key: string, rest: Partial<TeamTask> = {}) => ({
	key,
	status: "waiting" as const,
	dependsOn: [],
	workerState: null,
	waitReason: null,
	...rest,
});

const keys = (...tasks: ReturnType<typeof task>[]) =>
	tasksThatNeedYou(tasks).map(({ key }) => key);

test("names questions, failures and permission requests, and not normal work", () => {
	expect(
		keys(
			task("done", { status: "done" }),
			task("asks", { status: "blocked" }),
			task("failed", { status: "failed" }),
			task("permit", { status: "running", workerState: "needs_input" }),
			task("works", { status: "running", workerState: "working" }),
			task("later", { waitReason: "dependencies", dependsOn: ["works"] }),
		),
	).toEqual(["asks", "failed", "permit"]);
});

test("names a stopped task only while another task waits for it", () => {
	const stopped = task("stopped", { status: "canceled" });
	expect(keys(stopped, task("next", { dependsOn: ["stopped"] }))).toEqual([
		"stopped",
	]);
	expect(
		keys(stopped, task("next", { status: "canceled", dependsOn: ["stopped"] })),
	).toEqual([]);
});

test("names one task when several wait for disk space", () => {
	expect(
		keys(
			task("a", { waitReason: "disk_low" }),
			task("b", { waitReason: "disk_low" }),
		),
	).toEqual(["a"]);
});
