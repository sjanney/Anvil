import { expect, test } from "bun:test";
import { parseRunSpec } from "./input";

test("a bad run spec names each wrong field", () => {
	expect(() => parseRunSpec("{")).toThrow("The run spec is not valid JSON");
	expect(() => parseRunSpec('{"name":"a","command":1}')).toThrow(/^command: /m);
});
