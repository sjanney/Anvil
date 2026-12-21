import { constants } from "node:fs";
import { lstat, open } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";

const schema = z.object({
	alphabet: z.array(z.string().length(1)).min(1).max(64),
	weights: z.array(z.array(z.number()).max(64)).max(64),
});

const MAX_CHECKPOINT_BYTES = 64 * 1024;

export type TinyTextCheckpoint = z.output<typeof schema>;

export async function readTinyTextCheckpoint(
	runDir: string,
): Promise<TinyTextCheckpoint> {
	const directory = join(runDir, "checkpoints");
	if (
		!(await lstat(runDir)).isDirectory() ||
		!(await lstat(directory)).isDirectory()
	) {
		throw new Error("The run checkpoint directory is unavailable");
	}
	const file = await open(
		join(directory, "bigram.json"),
		constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
	);
	try {
		const stat = await file.stat();
		if (!stat.isFile() || stat.size > MAX_CHECKPOINT_BYTES)
			throw new Error("Invalid tiny text checkpoint");
		const buffer = Buffer.alloc(MAX_CHECKPOINT_BYTES + 1);
		const { bytesRead } = await file.read(buffer);
		if (bytesRead > MAX_CHECKPOINT_BYTES)
			throw new Error("Invalid tiny text checkpoint");
		const checkpoint = schema.parse(
			JSON.parse(buffer.toString("utf8", 0, bytesRead)),
		);
		const size = checkpoint.alphabet.length;
		if (
			new Set(checkpoint.alphabet).size !== size ||
			checkpoint.weights.length !== size ||
			checkpoint.weights.some((row) => row.length !== size)
		)
			throw new Error("Invalid tiny text checkpoint");
		return checkpoint;
	} finally {
		await file.close();
	}
}
