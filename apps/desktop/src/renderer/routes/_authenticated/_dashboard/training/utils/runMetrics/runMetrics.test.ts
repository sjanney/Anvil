import { describe, expect, test } from "bun:test";
import {
	bestRuns,
	type ComparableRun,
	headlineMetric,
	latestSample,
	metricFormat,
	metricLabel,
	previousBest,
} from "./runMetrics";

function run(
	id: string,
	createdAt: number,
	metrics: Record<string, number> | null,
	extra: Partial<ComparableRun> = {},
): ComparableRun {
	return {
		id,
		projectId: "p",
		spec: { command: "python3", args: ["train.py"] },
		status: "succeeded",
		createdAt,
		metrics,
		...extra,
	};
}

test("an eval score reads as a share, other metrics as plain numbers", () => {
	expect(metricFormat("exact_match", 0.8).style).toBe("percent");
	expect(metricFormat("number_match", 0.8).style).toBe("percent");
	expect(metricFormat("eval_loss", 0.8).style).toBeUndefined();
});

describe("headlineMetric", () => {
	test("prefers held-out loss, then accuracy, then any known metric", () => {
		expect(
			headlineMetric({ train_loss: 0.4, eval_accuracy: 0.9, eval_loss: 1.1 })
				?.key,
		).toBe("eval_loss");
		expect(headlineMetric({ epoch: 3, exact_match: 0.8 })?.key).toBe(
			"exact_match",
		);
		expect(headlineMetric({ epoch: 3, perplexity: 6 })?.key).toBe("perplexity");
		expect(headlineMetric({ epoch: 3 })).toBeNull();
		expect(headlineMetric(null)).toBeNull();
	});
});

describe("previousBest", () => {
	const now = run("now", 10, { val_loss: 0.64 });

	test("uses the best earlier finished run", () => {
		expect(
			previousBest(now, [
				run("a", 1, { val_loss: 0.72 }),
				run("b", 2, { val_loss: 0.66 }),
				now,
			]),
		).toBe(0.66);
	});

	test("ignores later runs, failed runs, other projects and other data", () => {
		expect(
			previousBest(now, [
				run("later", 11, { val_loss: 0.1 }),
				run("failed", 1, { val_loss: 0.1 }, { status: "failed" }),
				run("project", 1, { val_loss: 0.1 }, { projectId: "q" }),
				run(
					"data",
					1,
					{ val_loss: 0.1 },
					{ configuration: { recipe: "project-script", dataset: "other" } },
				),
			]),
		).toBeNull();
	});

	test("ignores other scripts and other models", () => {
		const args = (...values: string[]) => ({
			spec: { command: "python3", args: values },
		});
		expect(
			previousBest(
				run("now", 10, { val_loss: 0.6 }, args("a.py", "--model", "m")),
				[
					run("script", 1, { val_loss: 0.1 }, args("b.py", "--model", "m")),
					run("model", 2, { val_loss: 0.2 }, args("a.py", "--model=other")),
					run("same", 3, { val_loss: 0.7 }, args("a.py", "--model=m")),
				],
			),
		).toBe(0.7);
	});
});

test("bestRuns names the script of the best run in each comparable group", () => {
	expect([
		...bestRuns([
			run("a", 1, { val_loss: 0.7 }),
			run("b", 2, { val_loss: 0.6 }),
			run("alone", 3, { exact_match: 0.8 }),
		]),
	]).toEqual([["b", "train.py"]]);
});

test("latestSample reads the newest value of the main metric", () => {
	expect(
		latestSample([
			{ step: 1, values: { loss: 2, lr: 1 } },
			{ step: 2, values: { loss: 1 } },
			{ step: 3, values: { lr: 0.5 } },
		]),
	).toEqual({ key: "loss", value: 1, step: 2 });
	expect(latestSample([])).toBeNull();
	expect(
		latestSample([{ step: 1, values: { trained_tokens: 9, val_bpb: 2 } }])?.key,
	).toBe("val_bpb");
});

test("metricLabel turns a metric key into words", () => {
	expect(metricLabel("validation_loss")).toBe("Validation loss");
	expect(metricLabel("peak_vram_gib")).toBe("Peak VRAM (GiB)");
	expect(metricLabel("p95_latency_ms")).toBe("P95 latency (ms)");
});
