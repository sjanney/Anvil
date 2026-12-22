import type { RunSpec } from "./run-spec";

export const MAX_PLANNED_SEEDS = 8;

/** Sets command line flags, in place where the command already has them. */
export function withArguments(
	args: readonly string[],
	changes: Readonly<Record<string, string>>,
): string[] {
	const next = [...args];
	for (const [flag, value] of Object.entries(changes)) {
		const joined = next.filter((arg) => arg.startsWith(`${flag}=`)).at(-1);
		if (joined !== undefined) {
			next[next.lastIndexOf(joined)] = `${flag}=${value}`;
			continue;
		}
		const at = next.lastIndexOf(flag);
		if (at < 0) next.push(flag, value);
		else next[at + 1] = value;
	}
	return next;
}

/** Seeds that none of the runs used yet. */
export function unusedSeeds(
	specs: readonly Pick<RunSpec, "seed">[],
	count: number,
): number[] {
	const used = new Set(specs.map(({ seed }) => seed ?? 0));
	const seeds: number[] = [];
	for (let seed = 1; seeds.length < count; seed++)
		if (!used.has(seed)) seeds.push(seed);
	return seeds;
}
