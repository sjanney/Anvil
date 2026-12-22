import { expect, test } from "bun:test";
import type { RunStatus } from "@anvil/core";
import { runEvents, type WatchedRun } from "./runEvents";

const run = (id: string, status: RunStatus, createdAt = 0): WatchedRun => ({
	id,
	status,
	createdAt,
	spec: { name: id },
});

test("announces runs that ended, once, and not runs the person canceled", () => {
	const previous = new Map<string, RunStatus>([
		["done", "running"],
		["failed", "queued"],
		["canceled", "canceling"],
		["told", "succeeded"],
		["busy", "running"],
	]);
	const ended = runEvents(
		previous,
		[
			run("done", "succeeded"),
			run("failed", "failed"),
			run("canceled", "canceled"),
			run("told", "succeeded"),
			run("busy", "running"),
			run("old", "succeeded", 5),
			run("quick", "failed", 20),
		],
		10,
	);
	expect(ended.map(({ id }) => id)).toEqual(["done", "failed", "quick"]);
});
