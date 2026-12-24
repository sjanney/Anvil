import { expect, test } from "bun:test";
import type { RunStatus } from "@anvil/core";
import { recentRuns } from "./recentRuns";

const MAX = 100;

/** Answers with the newest of `total` runs, and remembers how many it was asked for. */
function makeHost(total: number) {
	const asked: number[] = [];
	const list = async (limit: number) => {
		asked.push(limit);
		return Array.from({ length: Math.min(limit, total) }, (_, index) => ({
			id: `run-${total - index}`,
		}));
	};
	return { asked, list };
}

const known = (total: number, active: number[] = []) =>
	new Map<string, RunStatus>(
		Array.from({ length: MAX }, (_, index) => {
			const number = total - index;
			return [
				`run-${number}`,
				active.includes(number) ? "running" : "succeeded",
			] as const;
		}),
	);

test("asks for a few runs when none can end", async () => {
	const { asked, list } = makeHost(200);
	expect(await recentRuns(list, known(200), MAX)).toHaveLength(20);
	expect(asked).toEqual([20]);
});

test("asks back to the oldest run that can end", async () => {
	const { list } = makeHost(200);
	const runs = await recentRuns(list, known(200, [150]), MAX);
	expect(runs.map(({ id }) => id)).toContain("run-150");
});

test("asks for the whole page when many runs are new", async () => {
	const { asked, list } = makeHost(240);
	expect(await recentRuns(list, known(200), MAX)).toHaveLength(MAX);
	expect(asked).toEqual([20, MAX]);
});
