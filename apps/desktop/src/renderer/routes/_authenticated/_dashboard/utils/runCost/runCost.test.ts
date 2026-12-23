import { expect, test } from "bun:test";
import type { Charge } from "@anvil/core";
import { runCost } from "./runCost";

const HOUR = 60 * 60_000;
const run = {
	id: "a",
	place: {
		kind: "provider" as const,
		provider: "runpod" as const,
		gpuType: "x",
	},
	usdPerHour: 2,
	startedAt: 0,
	finishedAt: null,
};

test("trusts the charge, and estimates from the price until there is one", () => {
	expect(runCost(run, [], HOUR / 2)).toEqual({ usd: 1, isEstimate: true });
	const charge = { runId: "a", usd: 0.9, confirmed: true } as Charge;
	expect(runCost(run, [charge], HOUR)).toEqual({
		usd: 0.9,
		isEstimate: false,
	});
	expect(runCost({ ...run, place: null }, [charge], HOUR)).toBeNull();
});
