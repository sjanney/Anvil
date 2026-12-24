import { expect, test } from "bun:test";
import {
	briefRow,
	briefRun,
	compareRuns,
	parseExamples,
	type RunDetails,
	type RunRow,
	waitForRun,
} from "./brief";

const id = "00000000-0000-4000-8000-000000000001";

/** A run of the LoRA recipe, which passes its whole script as one argument. */
const loraRun = {
	id,
	projectId: id,
	experimentId: id,
	spec: {
		version: 1,
		name: "SmolLM2-135M-Instruct · tickets",
		command: "python3",
		args: ["-c", "x".repeat(9000)],
		gpuIds: [],
		seed: 1,
	},
	status: "succeeded",
	stopReason: null,
	createdAt: 1_760_000_000_000,
	finishedAt: 1_760_000_100_000,
	logTail: "log ".repeat(1000),
	logTruncated: true,
	provenance: {
		code: "tree",
		data: [{ path: "a", kind: "content", hash: "1", bytes: 1 }],
		environment: { python: "3", platform: "mac", packages: { torch: "2" } },
	},
	metrics: Object.fromEntries(
		Array.from({ length: 40 }, (_, index) => [`metric_${index}`, index]),
	),
	artifacts: { metrics: { validation_loss: 1 }, checkpoints: [] },
	progress: {
		checkpoints: [],
		samples: Array.from({ length: 600 }, (_, step) => ({
			step,
			values: { loss: 1 },
		})),
	},
} as unknown as RunRow & RunDetails;

test("a list of 100 LoRA runs stays below 50 KB", () => {
	const rows = Array.from({ length: 100 }, () => briefRow(loraRun));
	expect(JSON.stringify(rows).length).toBeLessThan(50_000);
});

test("a list shows the validation metrics before the others", () => {
	const metrics = { ...loraRun.metrics, validation_loss: 0.5 };
	expect(briefRow({ ...loraRun, metrics }).metrics).toMatchObject({
		validation_loss: 0.5,
	});
});

test("a brief run cuts the script and the curve, but keeps its ends", () => {
	const brief = briefRun(loraRun);
	expect(JSON.stringify(brief).length).toBeLessThan(5000);
	expect(brief.progress.sampleCount).toBe(600);
	expect(brief.progress.samples.at(0)?.step).toBe(0);
	expect(brief.progress.samples.at(-1)?.step).toBe(599);
});

test("a comparison says if the code and the data are the same", () => {
	const other = {
		...loraRun,
		provenance: { ...loraRun.provenance, code: "changed", data: undefined },
		artifacts: { metrics: { accuracy: 0.9 }, checkpoints: [] },
	} as unknown as RunDetails;
	expect(compareRuns([loraRun, other])).toMatchObject({
		runs: [
			{ sameCode: true, sameData: true },
			{ sameCode: false, sameData: null },
		],
		metrics: [
			{ metric: "validation_loss", values: [1, null] },
			{ metric: "accuracy", values: [null, 0.9] },
		],
	});
});

test("waits until the run ends, or until the time is over", async () => {
	const waits: number[] = [];
	const sleep = async (ms: number) => waits.push(ms);
	const statuses = ["queued", "running", "succeeded"];
	const read = async () => ({ status: statuses.shift() ?? "running" });
	expect(await waitForRun(read, { sleep })).toMatchObject({ ended: true });
	expect(waits).toHaveLength(2);
	expect(await waitForRun(read, { sleep, timeoutMs: 6000 })).toEqual({
		run: { status: "running" },
		ended: false,
	});
	expect(waits.slice(2)).toEqual([5000, 1000]);
});

test("reads examples, and names the line that is wrong", () => {
	expect(parseExamples('{"prompt":"1+1","completion":"2"}\n\n')).toEqual([
		{ prompt: "1+1", expected: "2" },
	]);
	expect(() =>
		parseExamples('{"prompt":"a","expected":"b"}\n{"prompt":"c"}'),
	).toThrow("Line 2");
});
