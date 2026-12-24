import { expect, test } from "bun:test";
import { missingAgentStep } from "./missingAgentStep";

test("nothing is missing until the checks have answered", () => {
	expect(missingAgentStep({ installed: undefined, signedIn: null })).toBeNull();
	expect(missingAgentStep({ installed: true, signedIn: null })).toBeNull();
});

test("an agent is installed before it is signed in", () => {
	expect(missingAgentStep({ installed: false, signedIn: null })).toBe(
		"install",
	);
	expect(missingAgentStep({ installed: true, signedIn: false })).toBe(
		"sign-in",
	);
	expect(missingAgentStep({ installed: true, signedIn: true })).toBeNull();
});
