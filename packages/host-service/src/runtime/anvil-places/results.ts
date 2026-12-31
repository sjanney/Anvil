import { closeSync, mkdirSync, openSync, writeSync } from "node:fs";
import { readdir, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { GIB } from "@anvil/core";
import { z } from "zod";
import {
	findCheckpoints,
	keepCheckpoints,
} from "../anvil-runs/found-checkpoints";
import type { Shell } from "./shell";

const MAX_FILES = 10_000;
const MAX_BYTES = 50 * GIB;
const FREE_DISK_RESERVE = GIB;

/** The machine returned something that Anvil does not accept. */
export class RefusedError extends Error {}

/** The results stay on the machine until this computer has room for them. */
export class NoRoomError extends Error {}

const listSchema = z
	.array(
		z.object({
			path: z.string().max(1024),
			size: z.number().int().min(0),
		}),
	)
	.max(MAX_FILES);

type Listed = z.output<typeof listSchema>;

/** Only a file below the checkpoint folders, with no way out of them. */
function isSafe(path: string) {
	return (
		/^(checkpoints|work\/(code|out))\//.test(path) &&
		!/[\\\0]/.test(path) &&
		path.split("/").every((part) => !["", ".", ".."].includes(part))
	);
}

/** Puts the files of a stream into a new folder, so no link can lead out of it. */
function writer(folder: string, files: Listed) {
	let index = 0;
	let left = 0;
	let descriptor: number | undefined;
	const close = () => {
		if (descriptor !== undefined) closeSync(descriptor);
		descriptor = undefined;
	};
	const openNext = () => {
		while (descriptor === undefined && index < files.length) {
			const { path, size } = files[index++] as Listed[number];
			const target = join(folder, path);
			mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
			descriptor = openSync(target, "wx", 0o600);
			left = size;
			if (left === 0) close();
		}
	};
	openNext();
	return {
		write(chunk: Buffer) {
			let at = 0;
			while (at < chunk.length) {
				if (descriptor === undefined)
					throw new RefusedError("The machine sent more data than it listed.");
				const take = Math.min(left, chunk.length - at);
				writeSync(descriptor, chunk, at, take);
				at += take;
				left -= take;
				if (left === 0) {
					close();
					openNext();
				}
			}
		},
		complete: () => descriptor === undefined && index === files.length,
		close,
	};
}

/** Brings the checkpoints of an ended run into its folder on this machine. */
export async function fetchResults({
	shell,
	agent,
	outputDir,
	freeBytes,
	signal,
}: {
	shell: Shell;
	agent: (command: string) => string;
	outputDir: string;
	freeBytes: number | null;
	signal?: AbortSignal;
}) {
	const listing = await shell.run(agent("results"), { signal });
	if (listing.code !== 0)
		throw new Error(
			`The machine could not list its results: ${listing.stderr}`,
		);
	let files: Listed;
	try {
		files = listSchema.parse(JSON.parse(listing.stdout.toString("utf8")));
	} catch {
		throw new RefusedError(
			"The list of result files is not valid or too long, so Anvil copied none of them.",
		);
	}
	const unsafe = files.find(({ path }) => !isSafe(path));
	if (unsafe)
		throw new RefusedError(
			`The machine named a file outside the run folder (${JSON.stringify(unsafe.path)}), so Anvil copied no results.`,
		);
	if (files.length === 0) return 0;
	const bytes = files.reduce((sum, { size }) => sum + size, 0);
	const size = `${(bytes / GIB).toFixed(1)} GiB`;
	if (bytes > MAX_BYTES)
		throw new RefusedError(
			`The results have ${size}, more than Anvil copies from a machine.`,
		);
	if (freeBytes !== null && bytes > freeBytes - FREE_DISK_RESERVE)
		throw new NoRoomError(
			`The results need ${size}, more than this computer has room for. Free some space and Anvil copies them. Cancel the run to give them up.`,
		);

	const staging = join(outputDir, "remote", "pull");
	await rm(staging, { recursive: true, force: true });
	mkdirSync(staging, { recursive: true, mode: 0o700 });
	try {
		const output = writer(staging, files);
		try {
			const sent = await shell.run(agent("send"), {
				input: JSON.stringify(files),
				onData: output.write,
				maxBytes: bytes,
				signal,
			});
			if (sent.code !== 0 || !output.complete())
				throw new Error(`The machine did not send all results: ${sent.stderr}`);
		} finally {
			output.close();
		}
		const checkpoints = join(outputDir, "checkpoints");
		for (const name of await readdir(join(staging, "checkpoints")).catch(
			() => [],
		)) {
			mkdirSync(checkpoints, { recursive: true, mode: 0o700 });
			await rm(join(checkpoints, name), { recursive: true, force: true });
			await rename(join(staging, "checkpoints", name), join(checkpoints, name));
		}
		for (const source of ["code", "out"]) {
			const found = findCheckpoints(join(staging, "work", source), 0);
			if (found.length > 0) await keepCheckpoints(outputDir, found, null);
		}
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
	return files.length;
}
