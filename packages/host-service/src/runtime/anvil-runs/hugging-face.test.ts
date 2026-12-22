import { expect, spyOn, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	hubSearchInput,
	listCachedModels,
	previewDataset,
	searchHub,
} from "./hugging-face";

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

test("a preview says if the recipe can read the dataset, even without a row count", async () => {
	const answers: Record<string, unknown> = {
		"/splits": {
			splits: [
				{ config: "main", split: "test" },
				{ config: "main", split: "train" },
			],
		},
		"/first-rows": {
			features: [{ name: "question" }, { name: "answer" }],
			rows: [{ row: { question: "1 + 1", answer: "2" } }],
		},
	};
	const fetched = spyOn(globalThis, "fetch").mockImplementation((async (
		url: URL,
	) => {
		const answer = answers[url.pathname];
		return answer ? Response.json(answer) : new Response("", { status: 500 });
	}) as typeof fetch);
	try {
		expect(await previewDataset("openai/gsm8k")).toMatchObject({
			split: "train",
			format: "pairs",
			totalRows: null,
			rows: [["1 + 1", "2"]],
		});
	} finally {
		fetched.mockRestore();
	}
});

test("a preview shows a conversation as text", async () => {
	const answers: Record<string, unknown> = {
		"/splits": { splits: [{ config: "all", split: "train" }] },
		"/first-rows": {
			features: [{ name: "messages" }],
			rows: [
				{
					row: {
						messages: [
							{ role: "user", content: "Hi" },
							{ role: "assistant", content: "Hello" },
						],
					},
				},
			],
		},
	};
	const fetched = spyOn(globalThis, "fetch").mockImplementation((async (
		url: URL,
	) => Response.json(answers[url.pathname] ?? {})) as typeof fetch);
	try {
		expect(await previewDataset("org/chat")).toMatchObject({
			format: "chat",
			rows: [["user: Hi\n\nassistant: Hello"]],
		});
	} finally {
		fetched.mockRestore();
	}
});

test("a model whose total misses most weights does not pass the size limit", async () => {
	const model = (id: string, total: number, counted: number) => ({
		id,
		safetensors: {
			total,
			parameters: { BF16: counted },
			totalFileSize: 2 * counted,
		},
	});
	const fetched = spyOn(globalThis, "fetch").mockImplementation((async () =>
		Response.json([
			model("org/large", 600_000, 35e9),
			model("org/small", 1e9, 1e9),
		])) as unknown as typeof fetch);
	try {
		const found = await searchHub("models", {
			query: "",
			sort: "downloads",
			maxParameters: 5e9,
		});
		expect(found).toMatchObject([{ id: "org/small", fileBytes: 2e9 }]);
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
