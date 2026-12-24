import { expect, test } from "bun:test";
import { datasetFormat } from "./dataset-format";

test("tells how the recipe reads a row", () => {
	expect(
		datasetFormat({ messages: [{ role: "assistant", content: "Hi" }] }),
	).toBe("chat");
	expect(
		datasetFormat({ messages: [{ role: "user", content: "Hi" }] }),
	).toBeNull();
	expect(datasetFormat({ messages: [], text: "Once" })).toBe("text");
	expect(datasetFormat({ question: "1 + 1", answer: "2" })).toBe("pairs");
	expect(datasetFormat({ prompt: "Hi", chosen: [{ role: "x" }] })).toBeNull();
	expect(datasetFormat({ text: " ", label: 1 })).toBeNull();
});
