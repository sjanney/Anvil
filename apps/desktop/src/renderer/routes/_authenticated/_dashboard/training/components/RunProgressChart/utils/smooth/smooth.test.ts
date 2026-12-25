import { expect, test } from "bun:test";
import { smooth } from "./smooth";

test("calms noise, and does not lag behind a falling curve", () => {
	const noisy = Array.from({ length: 200 }, (_, at) => (at % 2 ? 3 : 1));
	for (const value of smooth(noisy).slice(10, -10))
		expect(Math.abs(value - 2)).toBeLessThan(0.1);

	const falling = Array.from({ length: 200 }, (_, at) => 200 - at);
	smooth(falling).forEach((value, at) => {
		expect(value).toBeCloseTo(falling[at] ?? 0);
	});
});
