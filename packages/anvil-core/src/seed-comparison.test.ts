import { expect, test } from "bun:test";
import { compareSeeds, criticalT } from "./seed-comparison";

const lower = { direction: "min" as const, tries: 1 };

/** The same "random" numbers on every machine. */
function normalNumbers(seed: number) {
	let state = seed;
	const uniform = () => {
		state = (state * 48_271) % 2_147_483_647;
		return state / 2_147_483_647;
	};
	return () =>
		Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}

test("critical values match the published t tables", () => {
	expect(criticalT(1, 0.05)).toBeCloseTo(6.314, 2);
	expect(criticalT(2, 0.05)).toBeCloseTo(2.92, 2);
	expect(criticalT(10, 0.025)).toBeCloseTo(2.228, 2);
	expect(criticalT(4, 0.005)).toBeCloseTo(4.604, 2);
});

test("identical setups are called better in at most 5% of experiments", () => {
	const next = normalNumbers(7);
	const rounds = 1500;
	for (const [setups, seeds] of [
		[2, 2],
		[5, 3],
		[10, 2],
	] as const) {
		let wins = 0;
		for (let round = 0; round < rounds; round++) {
			const results = Array.from({ length: setups }, () =>
				Array.from({ length: seeds }, next),
			);
			const total = (values: number[]) => values.reduce((a, b) => a + b);
			const [baseline = []] = results;
			const best = results.reduce((a, b) => (total(b) < total(a) ? b : a));
			if (best === baseline) continue;
			const { verdict } = compareSeeds(best, baseline, {
				direction: "min",
				tries: setups - 1,
			});
			if (verdict === "better") wins++;
		}
		expect(wins / rounds).toBeLessThanOrEqual(0.05);
	}
});

test("a clear difference is proven, and more tries need a clearer one", () => {
	const better = [0.7, 0.71];
	const base = [1, 1.02];
	expect(compareSeeds(better, base, lower)).toMatchObject({
		verdict: "better",
		reason: null,
	});
	expect(
		compareSeeds(better, base, { direction: "max", tries: 1 }).verdict,
	).toBe("worse");
	expect(compareSeeds(better, base, { ...lower, tries: 100 }).verdict).toBe(
		"unproven",
	);
});

test("an unproven result says why, and how many seeds would settle it", () => {
	expect(compareSeeds([0.5], [1, 1.1], lower)).toMatchObject({
		reason: "seeds",
		seedsNeeded: 2,
	});
	const close = compareSeeds([0.8, 0.9], [1, 1.1], lower);
	expect(close).toMatchObject({ verdict: "unproven", reason: "close" });
	expect(close.seedsNeeded).toBeGreaterThan(2);
	expect(close.difference?.value).toBeCloseTo(-0.2);
	expect(close.difference?.high).toBeGreaterThan(0);
	expect(compareSeeds([1, 1.1], [1.001, 1.1], lower)).toMatchObject({
		reason: "close",
		seedsNeeded: null,
	});
	expect(compareSeeds([0.9, 0.9], [1, 1], lower)).toMatchObject({
		verdict: "unproven",
		reason: "same_every_seed",
	});
});
