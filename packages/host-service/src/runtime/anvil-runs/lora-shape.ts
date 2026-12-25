import { open, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { LoraShape } from "@anvil/core";
import { z } from "zod";
import { cacheFolder, hubCache } from "./hugging-face";

const MAX_HEADER_BYTES = 100 * 1024 * 1024;
const headerSchema = z.record(
	z.string(),
	z.object({
		dtype: z.string(),
		shape: z.array(z.number().int().nonnegative()),
	}),
);
/** A weight inside a numbered block. The embeddings and the output layer are outside. */
const BLOCK_WEIGHT = /\.\d+\..*\.weight$/;

export class LoraShapeError extends Error {}

/** The first bytes of a safetensors file list its tensors, so the weights are not read. */
async function readHeader(file: string) {
	const handle = await open(file, "r");
	try {
		const { buffer } = await handle.read(Buffer.alloc(8), 0, 8, 0);
		const size = Number(buffer.readBigUInt64LE(0));
		if (size > MAX_HEADER_BYTES) throw new Error("The header is too large.");
		const header = await handle.read(Buffer.alloc(size), 0, size, 8);
		const { __metadata__: _, ...tensors } = JSON.parse(
			header.buffer.toString("utf8"),
		);
		return headerSchema.parse(tensors);
	} finally {
		await handle.close();
	}
}

/** Reads from a downloaded model what the built-in LoRA recipe would train. */
export async function readLoraShape(
	id: string,
	cache = hubCache(),
): Promise<LoraShape> {
	const root = join(cache, cacheFolder(id));
	const revision = await readFile(join(root, "refs", "main"), "utf8").catch(
		() => null,
	);
	if (!revision || !/^[a-f0-9]+$/.test(revision.trim()))
		throw new LoraShapeError(
			`${id} is not on this machine. Download it in Models first.`,
		);
	const snapshot = join(root, "snapshots", revision.trim());
	const [config, files] = await Promise.all([
		readFile(join(snapshot, "config.json"), "utf8").then(
			(text) => JSON.parse(text) as Record<string, unknown>,
		),
		readdir(snapshot),
	]);
	const weights = files.filter((file) => file.endsWith(".safetensors"));
	const tensors = Object.entries(
		Object.assign(
			{},
			...(await Promise.all(
				weights.map((file) => readHeader(join(snapshot, file))),
			)),
		) as z.output<typeof headerSchema>,
	);
	// PEFT treats these differently, so the count would be wrong.
	if (
		config.vision_config ||
		config.quantization ||
		config.quantization_config ||
		tensors.some(([name]) => /\.experts\./.test(name)) ||
		tensors.some(([, { dtype }]) => !/^(BF|F)\d+$/.test(dtype))
	)
		throw new LoraShapeError(
			`Anvil cannot count this for ${id}. It works for text models that are not quantized and have no experts.`,
		);
	let parameters = 0;
	let width = 0;
	for (const [name, { shape }] of tensors) {
		parameters += shape.reduce((product, size) => product * size, 1);
		const [first = 0, second = 0, ...more] = shape;
		if (second > 0 && more.length === 0 && BLOCK_WEIGHT.test(name))
			width += first + second;
	}
	if (width === 0)
		throw new LoraShapeError(`Anvil found no layers to train in ${id}.`);
	return { parameters, width };
}
