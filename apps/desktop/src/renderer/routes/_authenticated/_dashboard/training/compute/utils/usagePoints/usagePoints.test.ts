import { expect, test } from "bun:test";
import { usagePoints } from "./usagePoints";

test("breaks the line where nothing was measured", () => {
	const sample = (at: number) => ({ at, utilization: 50, usedMiB: 512 });
	const points = usagePoints(
		[sample(0), sample(60_000), sample(600_000)],
		1024 ** 3,
	);
	expect(points.map(({ at, usage, memory }) => [at, usage, memory])).toEqual([
		[0, 50, 50],
		[60_000, 50, 50],
		[60_001, null, null],
		[600_000, 50, 50],
	]);
});
