import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readLoraShape } from "./lora-shape";

const caches: string[] = [];
afterEach(() => {
	for (const cache of caches.splice(0))
		rmSync(cache, { recursive: true, force: true });
});

function model(
	files: Record<string, Record<string, number[]>>,
	config: object = {},
	dtype = "BF16",
) {
	const cache = mkdtempSync(join(tmpdir(), "anvil-shape-"));
	caches.push(cache);
	const root = join(cache, "models--org--tiny");
	const snapshot = join(root, "snapshots", "abc");
	mkdirSync(snapshot, { recursive: true });
	mkdirSync(join(root, "refs"));
	writeFileSync(join(root, "refs", "main"), "abc\n");
	writeFileSync(join(snapshot, "config.json"), JSON.stringify(config));
	for (const [name, shapes] of Object.entries(files)) {
		const header = Buffer.from(
			JSON.stringify({
				__metadata__: { format: "pt" },
				...Object.fromEntries(
					Object.entries(shapes).map(([key, shape]) => [
						key,
						{ dtype, shape, data_offsets: [0, 0] },
					]),
				),
			}),
		);
		const size = Buffer.alloc(8);
		size.writeBigUInt64LE(BigInt(header.length));
		writeFileSync(join(snapshot, name), Buffer.concat([size, header]));
	}
	return cache;
}

const LAYER = "model.layers.0.self_attn.q_proj.weight";

test("sums the layers of every file, without embeddings, norms and the output layer", async () => {
	const cache = model({
		"model-00001-of-00002.safetensors": {
			"model.embed_tokens.weight": [500, 64],
			[LAYER]: [96, 64],
			"model.layers.0.self_attn.q_proj.bias": [96],
			"model.layers.0.input_layernorm.weight": [64],
		},
		"model-00002-of-00002.safetensors": {
			"model.layers.1.mlp.up_proj.weight": [160, 64],
			"lm_head.weight": [500, 64],
		},
	});
	expect(await readLoraShape("org/tiny", cache)).toEqual({
		parameters: 500 * 64 * 2 + 96 * 64 + 96 + 64 + 160 * 64,
		width: 96 + 64 + 160 + 64,
	});
});

test("refuses models that it would count wrong", async () => {
	const layer = { "model.safetensors": { [LAYER]: [96, 64] } };
	for (const cache of [
		model(layer, { vision_config: {} }),
		model(layer, { quantization: { bits: 4 } }),
		model(layer, {}, "U32"),
		model({
			"model.safetensors": {
				"model.layers.0.mlp.experts.0.up_proj.weight": [96, 64],
			},
		}),
	])
		expect(readLoraShape("org/tiny", cache)).rejects.toThrow(
			"cannot count this",
		);
});

test("says that a model is not here", () => {
	expect(readLoraShape("org/missing", model({}))).rejects.toThrow(
		"not on this machine",
	);
});
