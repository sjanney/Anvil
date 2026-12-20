import { constants } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { runMetricsSchema } from "@anvil/core";

const MAX_METRICS_BYTES = 64 * 1024;

export async function checkpointPath(directory: string, name: string) {
	if (
		!name ||
		name === "." ||
		name === ".." ||
		basename(name) !== name ||
		name.includes("\0")
	)
		return null;
	const checkpoints = join(directory, "checkpoints");
	try {
		if (
			!(await lstat(directory)).isDirectory() ||
			!(await lstat(checkpoints)).isDirectory()
		)
			return null;
		const path = join(checkpoints, name);
		const stat = await lstat(path);
		return stat.isFile() || stat.isDirectory() ? path : null;
	} catch (error) {
		if (
			["ENOENT", "ENOTDIR"].includes(
				(error as NodeJS.ErrnoException).code ?? "",
			)
		)
			return null;
		throw error;
	}
}

export async function readRunArtifacts(directory: string) {
	const [metrics, checkpoints] = await Promise.all([
		readMetrics(join(directory, "metrics.json")),
		readdir(join(directory, "checkpoints"), { withFileTypes: true }).catch(
			() => [],
		),
	]);
	return {
		metrics,
		checkpoints: checkpoints
			.filter((entry) => entry.isFile() || entry.isDirectory())
			.map((entry) => entry.name)
			.sort()
			.slice(0, 100),
	};
}

export async function readRunMetrics(directory: string) {
	return readMetrics(join(directory, "metrics.json"));
}

async function readMetrics(file: string) {
	try {
		const handle = await open(
			file,
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
		);
		try {
			if (!(await handle.stat()).isFile()) return null;
			const buffer = Buffer.alloc(MAX_METRICS_BYTES + 1);
			const { bytesRead } = await handle.read(buffer);
			if (bytesRead > MAX_METRICS_BYTES) return null;
			const parsed = runMetricsSchema.safeParse(
				JSON.parse(buffer.toString("utf8", 0, bytesRead)),
			);
			return parsed.success ? parsed.data : null;
		} finally {
			await handle.close();
		}
	} catch {
		return null;
	}
}
