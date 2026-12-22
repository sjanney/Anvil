import { expect, test } from "bun:test";
import { fitParameters } from "./fitParameters";

const gpu = { id: 0, name: "GPU", usedMiB: 0, utilization: 0 };

test("uses the largest GPU, or the main memory without one", () => {
	const memoryBytes = 24 * 1024 ** 3;
	expect(fitParameters({ gpus: [], memoryBytes })).toBe(9_000_000_000);
	expect(
		fitParameters({
			gpus: [
				{ ...gpu, memoryMiB: 8192 },
				{ ...gpu, memoryMiB: 16384 },
			],
			memoryBytes,
		}),
	).toBe(6_000_000_000);
	expect(fitParameters(null)).toBeNull();
});
