import { expect, test } from "bun:test";
import { licenseLabel } from "./hubModel";

test("licenseLabel names known licenses and hides an unspecified one", () => {
	expect(licenseLabel("apache-2.0")).toBe("Apache 2.0");
	expect(licenseLabel("llama3.2")).toBe("Llama 3.2");
	expect(licenseLabel("bigscience-bloom")).toBe("bigscience-bloom");
	expect(licenseLabel("other")).toBeNull();
	expect(licenseLabel(null)).toBeNull();
});
