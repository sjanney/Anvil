import type { RunCheckpoint } from "@anvil/core";

/** The latest checkpoint that the playground and evals can open. */
export function newestOpenCheckpoint(
	checkpoints: readonly RunCheckpoint[] | undefined,
) {
	return checkpoints
		?.filter(({ format }) => format !== null && format !== undefined)
		.toSorted((a, b) => b.updatedAt - a.updatedAt)[0];
}
