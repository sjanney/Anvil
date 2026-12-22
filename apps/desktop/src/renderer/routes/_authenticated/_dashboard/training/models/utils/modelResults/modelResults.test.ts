import { expect, test } from "bun:test";
import type { TrainingRunRow } from "../../../types";
import { modelResults } from "./modelResults";

const run = (
	id: string,
	metrics: Record<string, number> | null,
	over: Partial<TrainingRunRow> = {},
): TrainingRunRow => ({
	id,
	projectId: "p",
	spec: { version: 1, name: id, command: "python3", args: [], gpuIds: [] },
	status: "succeeded",
	createdAt: 0,
	startedAt: 0,
	finishedAt: 1,
	exitCode: 0,
	configuration: { recipe: "lora", model: "org/m" },
	metrics,
	...over,
});

test("keeps the finished runs of one model, best first within each metric", () => {
	const results = modelResults("org/m", [
		run("worse", { validation_loss: 0.7 }),
		run("eval-low", { exact_match: 0.6 }),
		run("eval-high", { exact_match: 0.8 }),
		run("best", { validation_loss: 0.6 }),
		run("failed", { validation_loss: 0.1 }, { status: "failed" }),
		run("no-result", null),
		run("other", { validation_loss: 0.1 }, { configuration: null }),
		run(
			"script",
			{ validation_loss: 0.9 },
			{
				configuration: null,
				spec: {
					version: 1,
					name: "script",
					command: "python3",
					args: ["train.py", "--model", "org/m"],
					gpuIds: [],
				},
			},
		),
	]);
	expect(results.map(({ id }) => id)).toEqual([
		"best",
		"worse",
		"script",
		"eval-high",
		"eval-low",
	]);
});

test("reads speed and memory in the units that a run reports", () => {
	const [result] = modelResults("org/m", [
		run("a", {
			validation_loss: 1,
			p95_latency_ms: 182,
			tokens_per_second: 104,
			peak_vram_gib: 2,
			steps_per_minute: 20,
		}),
	]);
	expect(result).toMatchObject({
		p95LatencyMs: 182,
		tokensPerSecond: 104,
		peakMemoryBytes: 2 * 1024 ** 3,
		stepsPerMinute: 20,
	});
	expect(
		modelResults("org/m", [run("b", { loss: 1, peak_memory_gb: 1.5 })])[0]
			?.peakMemoryBytes,
	).toBe(1.5e9);
});
