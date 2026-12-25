import { expect, jest, test } from "bun:test";
import { KeepAwake } from "./keep-awake";

test("one block covers several runs and ends some time after the last one", () => {
	jest.useFakeTimers();
	try {
		let blocks = 0;
		let held = 0;
		const awake = new KeepAwake(() => {
			blocks++;
			held++;
			return () => {
				held--;
			};
		}, 1000);
		awake.set(false);
		expect(blocks).toBe(0);
		awake.set(true);
		awake.set(true);
		expect(held).toBe(1);

		awake.set(false);
		jest.advanceTimersByTime(900);
		awake.set(true);
		jest.advanceTimersByTime(5000);
		expect(held).toBe(1);

		awake.set(false);
		jest.advanceTimersByTime(900);
		awake.set(false);
		jest.advanceTimersByTime(100);
		expect(held).toBe(0);
		expect(blocks).toBe(1);

		awake.set(true);
		awake.stop();
		expect(held).toBe(0);
	} finally {
		jest.useRealTimers();
	}
});
