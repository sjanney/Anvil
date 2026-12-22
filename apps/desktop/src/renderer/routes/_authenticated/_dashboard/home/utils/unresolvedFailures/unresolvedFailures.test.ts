import { expect, test } from "bun:test";
import { unresolvedFailures } from "./unresolvedFailures";

const DAY = 24 * 60 * 60 * 1000;

test("lists only recent failures that no later run of the project replaced", () => {
	const now = 30 * DAY;
	const run = (
		id: string,
		projectId: string,
		status: "failed" | "succeeded" | "running",
		daysAgo: number,
	) => ({
		id,
		projectId,
		status,
		createdAt: now - daysAgo * DAY,
		finishedAt: now - (daysAgo - 0.5) * DAY,
	});
	expect(
		unresolvedFailures(
			[
				run("open", "a", "failed", 1),
				run("before", "a", "succeeded", 2),
				run("fixed", "b", "failed", 2),
				run("retry", "b", "running", 1),
				run("old", "c", "failed", 9),
				{ ...run("spent", "e", "failed", 1), stopReason: "budget" as const },
				run("sweep", "d", "failed", 2),
				run("queued with it", "d", "running", 1.9),
			],
			now,
		).map(({ id }) => id),
	).toEqual(["open", "sweep"]);
});
