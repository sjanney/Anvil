import { expect, test } from "bun:test";
import { sparklinePath } from "./sparklinePath";

test("a falling curve goes from the top left to the bottom right", () => {
	expect(sparklinePath([3, 2, 1], 54, 16)).toBe("M1.5 1.5L27.0 8.0L52.5 14.5");
});

test("a flat curve sits in the middle", () => {
	expect(sparklinePath([2, 2], 54, 16)).toBe("M1.5 8.0L52.5 8.0");
});

test("a long run keeps its ends and stays short", () => {
	const path = sparklinePath(
		Array.from({ length: 5000 }, (_, step) => 5000 - step),
		54,
		16,
	);
	expect(path?.match(/[ML]/g)).toHaveLength(32);
	expect(path).toStartWith("M1.5 1.5");
	expect(path).toEndWith("L52.5 14.5");
});

test("one value has no shape", () => {
	expect(sparklinePath([1, Number.NaN], 54, 16)).toBeNull();
});
