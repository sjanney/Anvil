import { expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hubSearchInput, listCachedModels, searchHub } from "./hugging-face";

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

test("lists only the models whose weights are complete", async () => {
	const cache = mkdtempSync(join(tmpdir(), "anvil-hub-"));
	const add = (name: string, files: Record<string, string>) => {
		const snapshot = join(cache, `models--${name}`, "snapshots", "abc");
		mkdirSync(snapshot, { recursive: true });
		mkdirSync(join(cache, `models--${name}`, "refs"));
		writeFileSync(join(cache, `models--${name}`, "refs", "main"), "abc");
		for (const [file, content] of Object.entries(files))
			writeFileSync(join(snapshot, file), content);
	};
	const config = JSON.stringify({ architectures: ["LlamaForCausalLM"] });
	try {
		add("org--ready", { "config.json": config, "model.safetensors": "1234" });
		add("org--empty", { "config.json": config });
		add("org--partial", {
			"config.json": config,
			"model-00001-of-00002.safetensors": "1",
		});
		expect(await listCachedModels(cache)).toEqual([
			{
				id: "org/ready",
				status: "downloaded",
				sizeBytes: config.length + 4,
				textGeneration: true,
			},
		]);
	} finally {
		rmSync(cache, { recursive: true, force: true });
	}
});
