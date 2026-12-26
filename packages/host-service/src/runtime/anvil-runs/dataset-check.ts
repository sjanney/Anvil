import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
	DEFAULT_MAX_LENGTH,
	datasetCheckSchema,
	datasetCheckScript,
} from "@anvil/core";
import { TrainingError } from "./training-error";

const TIMEOUT_MS = 5 * 60_000;

/** Reads a dataset as the recipe does, and reports its problems. */
export async function checkDataset(
	dataset: string,
	{
		interpreter = "python3",
		cwd,
		maxLength = DEFAULT_MAX_LENGTH,
	}: { interpreter?: string; cwd: string; maxLength?: number },
) {
	const output = await promisify(execFile)(
		interpreter,
		["-c", datasetCheckScript, dataset, String(maxLength)],
		{ cwd, timeout: TIMEOUT_MS, maxBuffer: 16 * 1024 ** 2 },
	).then(
		({ stdout }) => stdout,
		(error: Error & { stderr?: string; killed?: boolean }) => {
			throw new TrainingError(
				"PRECONDITION_FAILED",
				error.killed
					? "The check took too long, so Anvil stopped it."
					: `Anvil could not read the dataset: ${error.stderr?.trim().split("\n").at(-1) || error.message}`,
			);
		},
	);
	return datasetCheckSchema.parse(
		JSON.parse(output.trim().split("\n").at(-1) ?? ""),
	);
}
