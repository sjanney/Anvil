import type { TrainingRunRow } from "../../../types";

export interface RunSpan {
	run: TrainingRunRow;
	/** Shares of the window, from 0 to 1. */
	start: number;
	width: number;
}

/** Where each run is in a time window, and how much of the window has a run. */
export function runSpans(
	runs: readonly TrainingRunRow[],
	from: number,
	to: number,
): { spans: RunSpan[]; busy: number } {
	const spans = runs
		.flatMap((run) => {
			if (run.startedAt === null) return [];
			const start = Math.max(run.startedAt, from);
			const end = Math.min(run.finishedAt ?? to, to);
			return end > start
				? [
						{
							run,
							start: (start - from) / (to - from),
							width: (end - start) / (to - from),
						},
					]
				: [];
		})
		.sort((a, b) => a.start - b.start);
	let covered = 0;
	let busy = 0;
	for (const { start, width } of spans) {
		const end = start + width;
		busy += Math.max(0, end - Math.max(start, covered));
		covered = Math.max(covered, end);
	}
	return { spans, busy };
}
