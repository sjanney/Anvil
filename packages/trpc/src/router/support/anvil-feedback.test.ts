import { describe, expect, it } from "bun:test";
import { assertFeedbackAvailable } from "./anvil-feedback";

describe("assertFeedbackAvailable", () => {
	it("sends a user of local Anvil to its issues", () => {
		expect(() => assertFeedbackAvailable({ ANVIL_LOCAL: "1" })).toThrow(
			/sjanney\/Anvil\/issues/,
		);
	});

	it("changes nothing for a hosted API", () => {
		expect(() => assertFeedbackAvailable({})).not.toThrow();
	});
});
