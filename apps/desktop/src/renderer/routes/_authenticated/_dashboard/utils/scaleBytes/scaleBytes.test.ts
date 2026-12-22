import { expect, test } from "bun:test";
import { scaleBytes } from "./scaleBytes";

test("picks the largest unit that keeps the size at 1 or more", () => {
	expect(scaleBytes(999)).toEqual({ value: 999, unit: "byte" });
	expect(scaleBytes(1000)).toEqual({ value: 1, unit: "kilobyte" });
	expect(scaleBytes(129_516_541)).toEqual({
		value: 129.516541,
		unit: "megabyte",
	});
});
