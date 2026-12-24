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

/** A clock that only sleep moves. */
function fakeClock() {
	const waits: number[] = [];
	let time = 0;
	return {
		waits,
		now: () => time,
		sleep: async (ms: number) => {
			waits.push(ms);
			time += ms;
		},
	};
}

test("waits until the run ends, or until the time is over", async () => {
	const { waits, ...clock } = fakeClock();
	const statuses = ["queued", "running", "succeeded"];
	const read = async () => ({ status: statuses.shift() ?? "running" });
	expect(await waitForRun(read, clock)).toMatchObject({ ended: true });
	expect(waits).toHaveLength(2);
	expect(await waitForRun(read, { ...clock, timeoutMs: 6000 })).toEqual({
		run: { status: "running" },
		ended: false,
	});
	expect(waits.slice(2)).toEqual([5000, 1000]);
});

test("a wait goes on while the host restarts", async () => {
	const answers = ["running", null, null, "running", null, "succeeded"];
	const read = async () => {
		const status = answers.shift();
		if (!status) throw new Error("The host is not running");
		return { status };
	};
	expect(await waitForRun(read, fakeClock())).toEqual({
		run: { status: "succeeded" },
		ended: true,
	});
});

test("a wait ends when the host stays away, or does not know the run", async () => {
	const readOnce = (error: Error) => {
		let isFirst = true;
		return async () => {
			if (!isFirst) throw error;
			isFirst = false;
			return { status: "running" };
		};
	};
	const silent = fakeClock();
	await expect(
		waitForRun(readOnce(new Error("The host is not running")), silent),
	).rejects.toThrow("not running");
	expect(silent.now()).toBe(120_000);

	const deleted = fakeClock();
	const unknown = Object.assign(new Error("Run not found"), {
		data: { code: "NOT_FOUND" },
	});
	await expect(waitForRun(readOnce(unknown), deleted)).rejects.toThrow(
		"not found",
	);
	expect(deleted.waits).toHaveLength(1);

	const never = fakeClock();
	const read = async () => {
		throw new Error("The host is not running");
	};
	await expect(waitForRun(read, never)).rejects.toThrow("not running");
	expect(never.waits).toEqual([]);
});

test("reads examples, and names the line that is wrong", () => {
	expect(parseExamples('{"prompt":"1+1","completion":"2"}\n\n')).toEqual([
		{ prompt: "1+1", expected: "2" },
	]);
	expect(() =>
		parseExamples('{"prompt":"a","expected":"b"}\n{"prompt":"c"}'),
	).toThrow("Line 2");
});
