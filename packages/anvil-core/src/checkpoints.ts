const NAMED_STEP =
	/(?:^|[-_])(?:checkpoint|ckpt|step|global_step|iter|iteration|epoch)[-_]?(\d+)(?:\.\w+)?$/i;

/** The step in a name such as `checkpoint-500` or `step-200.pt`. */
export function stepFromName(name: string): number | null {
	const digits =
		NAMED_STEP.exec(name)?.[1] ?? /^(\d+)(?:\.\w+)?$/.exec(name)?.[1];
	return digits === undefined ? null : Number(digits);
}

interface Orderable {
	name: string;
	updatedAt: number;
	/** Absent from a host older than this field. */
	step?: number | null;
}

/**
 * Checkpoints with a step follow the step, because a copy can change the time.
 * One without a step, such as `final`, is placed by its time.
 */
export function newestFirst<T extends Orderable>(
	checkpoints: readonly T[],
): T[] {
	const stepped: { entry: T; step: number }[] = [];
	const others: T[] = [];
	for (const entry of checkpoints) {
		const step = entry.step ?? stepFromName(entry.name);
		if (step === null) others.push(entry);
		else stepped.push({ entry, step });
	}
	stepped.sort(
		(a, b) => b.step - a.step || b.entry.updatedAt - a.entry.updatedAt,
	);
	others.sort((a, b) => b.updatedAt - a.updatedAt);
	const ordered: T[] = [];
	let next = 0;
	for (const { entry } of stepped) {
		for (
			let other = others[next];
			other && other.updatedAt > entry.updatedAt;
			other = others[++next]
		)
			ordered.push(other);
		ordered.push(entry);
	}
	return [...ordered, ...others.slice(next)];
}
