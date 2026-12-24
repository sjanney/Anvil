import { describe, expect, test } from "bun:test";
import { assertPagesAvailable } from "./anvil-pages";

describe("assertPagesAvailable", () => {
	test("says what to do instead in local Anvil", () => {
		expect(() => assertPagesAvailable({ ANVIL_LOCAL: "1" })).toThrow(
			/not available in Anvil.*Claude artifact/,
		);
	});

	test("does nothing with a cloud API", () => {
		expect(() => assertPagesAvailable({})).not.toThrow();
	});
});
