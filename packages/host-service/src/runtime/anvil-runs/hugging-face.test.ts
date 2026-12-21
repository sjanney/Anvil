import { expect, spyOn, test } from "bun:test";
import { hubSearchInput, searchHub } from "./hugging-face";

test("searches one provider by size and reads each model's size and license", async () => {
	const fetched = spyOn(globalThis, "fetch").mockResolvedValue(
		Response.json([
			{
				id: "Qwen/Qwen3-0.6B",
				downloads: 5,
				safetensors: { total: 751_632_384 },
				tags: ["pytorch", "license:apache-2.0"],
			},
			{ id: "Qwen/old", safetensors: null },
			{ id: "Qwen/Qwen3-GGUF", tags: ["gguf"] },
		]),
	);
	try {
		const models = await searchHub(
			"models",
			hubSearchInput.parse({ query: "", author: "Qwen", maxParameters: 2e9 }),
		);
		const { searchParams } = new URL(String(fetched.mock.calls[0]?.[0]));
		expect(searchParams.get("author")).toBe("Qwen");
		expect(searchParams.get("num_parameters")).toBe("max:2000000000");
		expect(
			models.map(({ id, parameters, license }) => [id, parameters, license]),
		).toEqual([
			["Qwen/Qwen3-0.6B", 751_632_384, "apache-2.0"],
			["Qwen/old", null, null],
		]);
	} finally {
		fetched.mockRestore();
	}
});
