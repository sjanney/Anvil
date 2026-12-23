import { expect, test } from "bun:test";
import type { TrainingRunRow } from "../../../types";
import { runQueue } from "./runQueue";

const run = (
	id: string,
	fields: Partial<TrainingRunRow> & { gpuIds?: number[] } = {},
): TrainingRunRow => {
	const { gpuIds = [], ...row } = fields;
	return {
		id,
		projectId: "project",
		spec: { version: 1, name: id, command: "python3", args: [id], gpuIds },
		status: "queued",
		createdAt: 0,
		startedAt: null,
		finishedAt: null,
		exitCode: null,
		...row,
	};
};

test("names the run that has to end first in the CPU queue and on a GPU", () => {
	const queue = runQueue(
		[
			run("cpu second", { createdAt: 3 }),
			run("cpu first", { createdAt: 2 }),
			run("cpu now", { status: "running" }),
			run("gpu 1 next", { createdAt: 4, gpuIds: [1] }),
			run("gpu 0 now", { status: "running", gpuIds: [0] }),
			run("gpu 1 now", { status: "running", gpuIds: [1] }),
		],
		new Map(),
	);
	expect(queue.map(({ run: { id }, waitingFor }) => [id, waitingFor])).toEqual([
		["cpu first", "cpu now"],
		["cpu second", "cpu first"],
		["gpu 1 next", "gpu 1 now"],
	]);
});

test("does not wait for a run that waits for the disk", () => {
	const disk = { reason: "disk" as const, neededBytes: 1, freeBytes: 0 };
	const [, second] = runQueue(
		[run("large", { createdAt: 1 }), run("small", { createdAt: 2 })],
		new Map([["large", disk]]),
	);
	expect(second?.waitingFor).toBeUndefined();
});

test("expects the middle time of earlier runs with the same command", () => {
	const past = [10, 30, 900].map((finishedAt, index) => ({
		...run(`past ${index}`, {
			status: "succeeded",
			finishedAt: finishedAt + 1,
		}),
		startedAt: 1,
		spec: run("again").spec,
	}));
	const [again] = runQueue([run("again"), ...past], new Map());
	expect(again?.expectedMs).toBe(30);
	expect(runQueue([run("new"), ...past], new Map())[0]?.expectedMs).toBeNull();
});

test("keeps remote runs out of the queue of this machine", () => {
	const place = { kind: "ssh" as const, machineId: "lab" };
	const queue = runQueue(
		[
			run("remote now", { status: "running", place }),
			run("local", { createdAt: 2 }),
			run("remote next", { createdAt: 1, place }),
		],
		new Map(),
	);
	expect(queue.map(({ waitingFor }) => waitingFor)).toEqual([
		undefined,
		undefined,
	]);
});
