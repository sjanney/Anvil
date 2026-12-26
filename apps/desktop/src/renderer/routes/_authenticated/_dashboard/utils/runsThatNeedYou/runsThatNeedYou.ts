import { isContactLost } from "../runPlace";
import { unresolvedFailures } from "../unresolvedFailures";

type Run = Parameters<typeof isContactLost>[0] &
	Parameters<typeof unresolvedFailures>[0][number] & {
		id: string;
		archivedAt?: number | null;
	};

/** Runs that do not answer, and failures that nobody has dealt with. */
export const runsThatNeedYou = <T extends Run>(
	runs: readonly T[],
	now: number,
	dismissed: readonly string[],
): T[] => [
	// A lost run can still cost money, so nobody can dismiss it.
	...runs.filter(isContactLost),
	...unresolvedFailures(runs, now).filter(
		({ id, archivedAt }) => !archivedAt && !dismissed.includes(id),
	),
];
