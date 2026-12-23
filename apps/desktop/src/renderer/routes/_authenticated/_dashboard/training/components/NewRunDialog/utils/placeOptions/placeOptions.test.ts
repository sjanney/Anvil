import { expect, test } from "bun:test";
import type { Costs } from "@anvil/core";
import { placeOptions } from "./placeOptions";

const costs: Costs = {
	monthStart: 0,
	spentUsd: 8,
	reservedUsd: 1,
	limits: { maxUsdPerMonth: 20, maxUsdPerRun: 5 },
	charges: [],
};
const gpu = (gpuType: string, usdPerHour: number, available = true) => ({
	gpuType,
	name: gpuType,
	memoryGiB: 24,
	usdPerHour,
	available,
});
const options = (limits = costs.limits, spentUsd = costs.spentUsd) =>
	placeOptions({
		machines: [],
		providers: [
			{ provider: "runpod", supported: true, connected: true, problem: null },
			{
				provider: "baseten",
				supported: false,
				connected: false,
				problem: null,
			},
		],
		gpus: {
			runpod: [
				gpu("cheap", 0.69),
				gpu("dear", 2.99),
				gpu("gone", 1, false),
				gpu("unpriced", 0),
			],
		},
		costs: { ...costs, limits, spentUsd },
		maxMinutes: 120,
	}).map(({ key, problem }) => [key, problem]);

test("says why a paid place cannot take the run", () => {
	expect(options()).toEqual([
		["local", null],
		["runpod:cheap", null],
		["runpod:dear", "run_limit"],
		["runpod:gone", "unavailable"],
		["runpod:unpriced", "no_price"],
		["baseten", "unsupported"],
	]);
	expect(options(costs.limits, 18)[1]).toEqual(["runpod:cheap", "month_limit"]);
	expect(options({ maxUsdPerMonth: 0, maxUsdPerRun: 0 })[1]).toEqual([
		"runpod:cheap",
		"no_limit",
	]);
});
