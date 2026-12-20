import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { AnvilRuns } from "./anvil-runs";
import { reserveGpus } from "./gpu";

function trainingProcess() {
	return Object.assign(new EventEmitter(), {
		stdin: new PassThrough(),
		stdout: new PassThrough(),
		stderr: new PassThrough(),
	});
}

test("serializes runs, cancels the active process, and retains its output", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-runs-"));
	const sqlite = new Database(":memory:");
	try {
		const db = drizzle(sqlite, { schema });
		runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
		db.insert(schema.projects).values({ id: "project", repoPath: root }).run();
		const children: ReturnType<typeof trainingProcess>[] = [];
		const nextStarted = Promise.withResolvers<void>();
		const runs = new AnvilRuns(db as unknown as HostDb, root, {
			startProcess: () => {
				const process = trainingProcess();
				children.push(process);
				if (children.length === 2) nextStarted.resolve();
				return process;
			},
		});
		const spec = runSpecSchema.parse({
			version: 1,
			name: "Regression",
			command: "python3",
		});
		const first = await runs.enqueue("project", spec);
		const second = await runs.enqueue("project", spec);
		if (!first || !second || !children[0])
			throw new Error("Could not queue the runs");
		expect(first.status).toBe("running");
		expect(second.status).toBe("queued");

		children[0].stdout.write("training output\n");
		expect(runs.cancel(first.id)?.status).toBe("canceling");
		expect(children[0].stdin.writableEnded).toBe(true);
		expect(children).toHaveLength(1);
		children[0].emit("close", null);
		await nextStarted.promise;
		expect(runs.find(first.id)).toMatchObject({
			status: "canceled",
			logTail: "training output\n",
		});
		expect(runs.find(second.id)?.status).toBe("running");
		children[1]?.emit("close", 0);
		await runs.stop();

		const reopened = new AnvilRuns(db as unknown as HostDb, root);
		expect(reopened.find(second.id)).toMatchObject({
			status: "succeeded",
			exitCode: 0,
		});
	} finally {
		sqlite.close();
		rmSync(root, { recursive: true, force: true });
	}
});

test("leases disjoint GPUs across two host services sharing one lease directory", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-gpu-"));
	const sqliteA = new Database(":memory:");
	const sqliteB = new Database(":memory:");
	try {
		const inventory = [
			{ index: 0, uuid: "GPU-a", name: "First GPU" },
			{ index: 1, uuid: "GPU-b", name: "Second GPU" },
		];
		const start = (sqlite: Database, directory: string) => {
			const db = drizzle(sqlite, { schema });
			runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
			db.insert(schema.projects)
				.values({ id: "project", repoPath: root })
				.run();
			const children: ReturnType<typeof trainingProcess>[] = [];
			const assignments: string[][] = [];
			const runs = new AnvilRuns(db as unknown as HostDb, directory, {
				discoverGpus: async () => inventory,
				reserveGpus: (spec, devices) =>
					reserveGpus(spec, devices, join(root, "leases")),
				startProcess: (_spec, _cwd, _output, gpuUuids) => {
					assignments.push(gpuUuids);
					const child = trainingProcess();
					children.push(child);
					return child;
				},
			});
			return { runs, children, assignments };
		};
		const first = start(sqliteA, join(root, "one"));
		const second = start(sqliteB, join(root, "two"));
		const spec = runSpecSchema.parse({
			version: 1,
			name: "GPU run",
			command: "python3",
			gpuCount: 1,
		});
		const a = await first.runs.enqueue("project", spec);
		const b = await second.runs.enqueue("project", spec);
		expect(a.assignedGpuIds).toEqual([0]);
		expect(b.assignedGpuIds).toEqual([1]);
		expect(first.assignments).toEqual([["GPU-a"]]);
		expect(second.assignments).toEqual([["GPU-b"]]);
		const blocked = await second.runs.enqueue("project", {
			...spec,
			gpuCount: undefined,
			gpuIds: [0],
		});
		expect(blocked.status).toBe("queued");
		first.children[0]?.emit("close", 0);
		await first.runs.stop();
		await second.runs.enqueue("project", spec);
		expect(second.runs.find(blocked.id)?.assignedGpuIds).toEqual([0]);
		expect(second.assignments).toEqual([["GPU-b"], ["GPU-a"]]);
		for (const child of second.children) child.emit("close", 0);
		await second.runs.stop();
	} finally {
		sqliteA.close();
		sqliteB.close();
		rmSync(root, { recursive: true, force: true });
	}
});

test("compares captured evaluation metrics and records a regression once", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-eval-"));
	const sqlite = new Database(":memory:");
	try {
		const db = drizzle(sqlite, { schema });
		runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
		db.insert(schema.projects).values({ id: "project", repoPath: root }).run();
		const baselineId = "2b8b52dc-211d-4b56-9e4a-d0d82d85cc62";
		db.insert(schema.anvilTrainingRuns)
			.values({
				id: baselineId,
				projectId: "project",
				spec: runSpecSchema.parse({
					version: 1,
					name: "Baseline",
					command: "python3",
				}),
				status: "succeeded",
				createdAt: 1,
				metrics: { loss: 0.5, baseline_only: 2 },
			})
			.run();
		const child = trainingProcess();
		const notices: string[] = [];
		const runs = new AnvilRuns(db as unknown as HostDb, root, {
			startProcess: () => child,
			notify: async (event) => {
				notices.push(event.kind);
			},
		});
		const run = await runs.enqueue(
			"project",
			runSpecSchema.parse({
				version: 1,
				name: "Candidate",
				command: "python3",
				regression: {
					baselineRunId: baselineId,
					metric: "loss",
					direction: "lower",
					tolerance: 0.125,
				},
				notifyOn: ["eval.regressed"],
			}),
		);
		await writeFile(
			join(root, run.id, "metrics.json"),
			'{"loss":0.75,"candidate_only":3}',
		);
		child.emit("close", 0);
		await runs.stop();
		await writeFile(join(root, run.id, "metrics.json"), '{"loss":0.125}');
		expect(await runs.compare(baselineId, run.id)).toEqual({
			baselineId,
			candidateId: run.id,
			metrics: [
				{ metric: "loss", baseline: 0.5, candidate: 0.75, delta: 0.25 },
			],
			baselineOnly: [["baseline_only", 2]],
			candidateOnly: [["candidate_only", 3]],
		});
		expect(runs.events(0, 10).map((event) => event.kind)).toEqual([
			"run.completed",
			"eval.regressed",
		]);
		expect(notices).toEqual(["eval.regressed"]);
	} finally {
		sqlite.close();
		rmSync(root, { recursive: true, force: true });
	}
});
