import { expect, test } from "bun:test";
import { readLoopLog } from ".";

test("reads results.tsv: the metric is the second column and a crash is no result", () => {
	const log = readLoopLog(
		[
			"commit\tval_bpb\tmemory_gb\tstatus\tdescription",
			"a1b2c3d\t0.997900\t44.0\tkeep\tbaseline",
			"b2c3d4e\t0.993200\t44.2\tkeep\tincrease LR to 0.04",
			"c3d4e5f\t1.005000\t44.0\tdiscard\tswitch to GeLU activation",
			"d4e5f6g\t0.000000\t0.0\tcrash\tdouble model width (OOM)",
			"",
		].join("\n"),
		"results.tsv",
	);
	expect(log.format).toBe("autoresearch");
	expect(log.metric).toBe("val_bpb");
	expect(log.direction).toBeNull();
	expect(log.runs.map(({ status, value }) => [status, value])).toEqual([
		["keep", 0.9979],
		["keep", 0.9932],
		["discard", 1.005],
		["crash", null],
	]);
	expect(log.runs[1]?.description).toBe("increase LR to 0.04");
});

test("reads .auto/log.jsonl: only the last segment, without ignored runs", () => {
	const lines = [
		{
			type: "config",
			name: "old",
			metricName: "total_ms",
			bestDirection: "lower",
		},
		{
			run: 1,
			commit: "aaaaaaa",
			metric: 50,
			status: "keep",
			description: "old baseline",
		},
		{ type: "config", metricName: "score", bestDirection: "higher" },
		{
			run: 2,
			commit: "bbbbbbb",
			metric: 10,
			status: "keep",
			description: "baseline",
			timing: { runSeconds: 12, checksSeconds: 0, spans: [] },
		},
		{
			run: 3,
			commit: "ccccccc",
			metric: 0,
			status: "crash",
			description: "broke it",
		},
		{
			run: 4,
			commit: "ddddddd",
			metric: 14,
			status: "checks_failed",
			description: "fails checks",
		},
		{
			run: 5,
			commit: "eeeeeee",
			metric: 13,
			status: "keep",
			description: "better",
		},
		{
			run: 6,
			commit: "fffffff",
			metric: 15,
			status: "keep",
			description: "looked wrong",
		},
		{ type: "ignore", run: 6, reason: "noise" },
		"not json",
	];
	const log = readLoopLog(
		lines
			.map((line) => (typeof line === "string" ? line : JSON.stringify(line)))
			.join("\n"),
		"log.jsonl",
	);
	expect(log.format).toBe("pi-autoresearch");
	expect(log.metric).toBe("score");
	expect(log.direction).toBe("max");
	expect(
		log.runs.map(({ commit, status, value }) => [commit, status, value]),
	).toEqual([
		["bbbbbbb", "keep", 10],
		["ccccccc", "crash", null],
		["ddddddd", "crash", null],
		["eeeeeee", "keep", 13],
	]);
	expect(log.runs[0]?.seconds).toBe(12);
	expect(log.command).toBe("bash .auto/measure.sh");
});

test("says which formats it reads when it knows none", () => {
	expect(() => readLoopLog("hello", "notes.txt")).toThrow(
		"It reads autoresearch and pi-autoresearch logs",
	);
});
