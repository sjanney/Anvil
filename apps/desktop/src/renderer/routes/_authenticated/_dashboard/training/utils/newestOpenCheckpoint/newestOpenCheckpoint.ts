import { newestFirst, type RunCheckpoint } from "@anvil/core";

/** The latest checkpoint that the playground and evals can open. */
export function newestOpenCheckpoint(
	checkpoints: readonly RunCheckpoint[] | undefined,
) {
	return newestFirst(
		checkpoints?.filter(
			({ format }) => format !== null && format !== undefined,
		) ?? [],
	)[0];
}
