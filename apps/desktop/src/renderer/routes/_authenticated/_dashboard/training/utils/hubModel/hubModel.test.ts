import { expect, test } from "bun:test";
import { licenseLabel, weightBytes } from "./hubModel";

test("licenseLabel names known licenses and hides an unspecified one", () => {
	expect(licenseLabel("apache-2.0")).toBe("Apache 2.0");
	expect(licenseLabel("llama3.2")).toBe("Llama 3.2");
	expect(licenseLabel("bigscience-bloom")).toBe("bigscience-bloom");
	expect(licenseLabel("other")).toBeNull();
	expect(licenseLabel(null)).toBeNull();
});

test("weightBytes takes the file size of a quantized model", () => {
	expect(weightBytes({ parameters: 35e9, fileBytes: 21e9 })).toBe(21e9);
	expect(weightBytes({ parameters: 1e9, fileBytes: 4e9 })).toBe(2e9);
	expect(weightBytes({ parameters: 1e9 })).toBe(2e9);
	expect(weightBytes({ fileBytes: 4e9 })).toBeNull();
});
