import { expect, test } from "bun:test";
import type { TrainingRunRow } from "../../../types";
import { runSpans } from "./runSpans";

const run = (startedAt: number | null, finishedAt: number | null) =>
	({ startedAt, finishedAt }) as TrainingRunRow;

test("cuts runs to the window and counts shared time once", () => {
	const { spans, busy } = runSpans(
		[run(150, null), run(50, 120), run(110, 130), run(0, 90), run(null, null)],
		100,
		200,
	);
	expect(spans.map(({ start, width }) => [start, width])).toEqual([
		[0, 0.2],
		[0.1, 0.2],
		[0.5, 0.5],
	]);
	expect(busy).toBeCloseTo(0.8);
});
