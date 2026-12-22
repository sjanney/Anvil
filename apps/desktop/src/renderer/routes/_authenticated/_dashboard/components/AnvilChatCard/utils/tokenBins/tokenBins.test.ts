import { expect, test } from "bun:test";
import { countLonger, tokenBins } from "./tokenBins";

test("bins hold every example, and the cutoff counts only longer ones", () => {
	const lengths = [
		[1, 2],
		[64, 3],
		[65, 1],
		[512, 4],
		[900, 1],
	] as const;
	const { bins, width } = tokenBins(lengths);
	expect(width).toBe(64);
	expect(bins.reduce((sum, { count }) => sum + count, 0)).toBe(11);
	expect([bins[0]?.count, bins[1]?.count, bins[7]?.count]).toEqual([5, 1, 4]);
	expect(countLonger(lengths, 512)).toBe(1);
});
