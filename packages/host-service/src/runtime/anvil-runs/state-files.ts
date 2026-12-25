import { constants, type Stats } from "node:fs";
import { type FileHandle, open } from "node:fs/promises";
import { z } from "zod";

const MAX_STATE_BYTES = 16 * 1024 * 1024;
const MAX_CACHED = 2000;
const MAX_LOGGED = 20;

async function readState<T>(
	file: string,
	read: (handle: FileHandle, info: Stats) => T | Promise<T>,
) {
	try {
		const handle = await open(
			file,
			constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
		);
		try {
			const info = await handle.stat();
			if (!info.isFile() || info.size > MAX_STATE_BYTES) return null;
			return await read(handle, info);
		} finally {
			await handle.close();
		}
	} catch {
		return null;
	}
}

export function readJson<T>(file: string, schema: z.ZodType<T>) {
	return readState(file, async (handle) =>
		schema.parse(JSON.parse(await handle.readFile("utf8"))),
	);
}

const trainerStateSchema = z.object({
	global_step: z.number().int().min(0).nullish().catch(null),
	log_history: z.array(z.record(z.string(), z.unknown())).nullish().catch(null),
});

interface TrainerState {
	step: number | null;
	/** The numbers that Trainer logged at that step. */
	logged: Record<string, number>[];
}

const cached = new Map<string, { version: string; state: TrainerState }>();

/** Each state holds the whole history of the run, and an open page asks every two seconds. */
export function readTrainerState(file: string) {
	return readState(file, async (handle, { mtimeMs, size, ino }) => {
		const version = `${mtimeMs}:${size}:${ino}`;
		const known = cached.get(file);
		cached.delete(file);
		const entry =
			known?.version === version
				? known
				: { version, state: parse(await handle.readFile("utf8")) };
		cached.set(file, entry);
		const [oldest] = cached.keys();
		if (cached.size > MAX_CACHED && oldest) cached.delete(oldest);
		return entry.state;
	});
}

function parse(text: string): TrainerState {
	const { global_step: step, log_history: history } = trainerStateSchema.parse(
		JSON.parse(text),
	);
	if (step == null) return { step: null, logged: [] };
	return {
		step,
		logged: (history ?? [])
			.filter((entry) => entry.step === step)
			.slice(0, MAX_LOGGED)
			.map((entry) =>
				Object.fromEntries(
					Object.entries(entry).filter(
						(value): value is [string, number] => typeof value[1] === "number",
					),
				),
			),
	};
}
