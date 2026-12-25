import { expect, test } from "bun:test";
import { readOutputMetricLine, readOutputMetrics } from "./output-metrics";

test("reads METRIC lines and name: value lines, and keeps the last value", () => {
	const output = [
		"step 10 loss: 2.31",
		"METRIC total_µs=15200",
		"---",
		"val_bpb:          0.997900",
		"training_seconds: 300.1",
		"val_bpb: 0.9952",
		"score = 7e-1",
	].join("\n");
	expect(readOutputMetrics(output)).toEqual({
		total_µs: 15200,
		val_bpb: 0.9952,
		training_seconds: 300.1,
		score: 0.7,
	});
});

test("ignores text that is not a lone name and number", () => {
	expect(
		readOutputMetrics("loss: nan\nepoch 3: 0.5 done\nbest: 0.4 at step 9"),
	).toEqual({});
});

test("reads one line at a time for a log that streams", () => {
	expect(readOutputMetricLine("METRIC build_s=12.5")).toEqual([
		"build_s",
		12.5,
	]);
	expect(readOutputMetricLine("Building 12 files")).toBeNull();
});
