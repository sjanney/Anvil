import { Database } from "bun:sqlite";
import { expect, spyOn, test } from "bun:test";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { AnvilRuns } from "./anvil-runs";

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
		const runs = new AnvilRuns(db as unknown as HostDb, root, () => {
			const process = trainingProcess();
			children.push(process);
			return process;
		});
		const spec = runSpecSchema.parse({
			version: 1,
			name: "Regression",
			command: "python3",
		});
		const first = runs.enqueue("project", spec);
		const second = runs.enqueue("project", spec);
		if (!first || !second || !children[0])
			throw new Error("Could not queue the runs");
		expect(first.status).toBe("running");
		expect(second.status).toBe("queued");

		children[0].stdout.write("training output\n");
		expect(runs.cancel(first.id)?.status).toBe("canceling");
		expect(children[0].stdin.writableEnded).toBe(true);
		expect(children).toHaveLength(1);
		children[0].emit("close", null);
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

function setup(repoPath?: string) {
	const root = mkdtempSync(join(tmpdir(), "anvil-runs-"));
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	db.insert(schema.projects)
		.values({ id: "project", repoPath: repoPath ?? root })
		.run();
	const children: ReturnType<typeof trainingProcess>[] = [];
	const open = (ready?: Promise<unknown>) =>
		new AnvilRuns(
			db as unknown as HostDb,
			root,
			() => {
				const child = trainingProcess();
				children.push(child);
				return child;
			},
			ready,
		);
	return {
		root,
		db,
		sqlite,
		children,
		open,
		[Symbol.dispose]() {
			sqlite.close();
			rmSync(root, { recursive: true, force: true });
		},
	};
}

const spec = (name: string) =>
	runSpecSchema.parse({ version: 1, name, command: "python3" });

test("starts runs in launch order when they share a timestamp", () => {
	using host = setup();
	const now = spyOn(Date, "now").mockReturnValue(1);
	try {
		const runs = host.open();
		const ids = ["d", "c", "b", "a"];
		for (const id of ids) runs.enqueue("project", spec(id), id);
		for (const [index, id] of ids.entries()) {
			expect(runs.find(id)?.status).toBe("running");
			host.children[index]?.emit("close", 0);
		}
	} finally {
		now.mockRestore();
	}
});

test("finishes a run when a detached process keeps its output open", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("first"), "first");
	runs.enqueue("project", spec("second"), "second");
	host.children[0]?.emit("exit", 0);
	await Bun.sleep(600);
	expect(runs.find("first")?.status).toBe("succeeded");
	expect(runs.find("second")?.status).toBe("running");
});

test("shutdown records the interruption without waiting for the trainer", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("run"), "run");
	host.children[0]?.stdout.write("epoch 1\n");
	await runs.stop();
	expect(host.children[0]?.stdin.writableEnded).toBe(true);
	expect(runs.find("run")).toMatchObject({
		status: "interrupted",
		logTail: "epoch 1\n",
	});
});

test("waits for the previous supervisor and the environment after a restart", async () => {
	using host = setup();
	const previous = Bun.spawn(["sleep", "30"]);
	writeFileSync(join(host.root, "supervisor.pid"), String(previous.pid));
	const row = { projectId: "project", spec: spec("run"), createdAt: 1 };
	host.db
		.insert(schema.anvilTrainingRuns)
		.values([
			{ ...row, id: "running", status: "running" },
			{ ...row, id: "canceling", status: "canceling" },
			{ ...row, id: "queued", status: "queued" },
		])
		.run();
	const environment = Promise.withResolvers<void>();
	const runs = host.open(environment.promise);
	expect(runs.find("running")?.status).toBe("interrupted");
	expect(runs.find("canceling")?.status).toBe("canceled");
	environment.resolve();
	await Bun.sleep(150);
	expect(host.children).toHaveLength(0);
	previous.kill("SIGKILL");
	await previous.exited;
	await Bun.sleep(150);
	expect(runs.find("queued")?.status).toBe("running");
});

test("a project removal cancels its unfinished runs and proposals", () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("active"), "active");
	runs.enqueue("project", spec("queued"), "queued");
	const proposal = runs.propose("project", undefined, spec("proposed"));
	runs.cancelProject("project");
	expect(runs.proposal(proposal.id)?.status).toBe("declined");
	expect(runs.find("active")?.status).toBe("canceling");
	expect(runs.find("queued")?.status).toBe("canceled");
});

test("a missing project folder fails the run with a clear message", () => {
	using host = setup("/anvil/missing");
	const run = host.open().enqueue("project", spec("run"));
	expect(run).toMatchObject({
		status: "failed",
		logTail: "The project folder does not exist: /anvil/missing",
	});
});

test("an approved proposal starts once and preserves the approved specification", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-proposals-"));
	const sqlite = new Database(":memory:");
	try {
		const db = drizzle(sqlite, { schema });
		runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
		db.insert(schema.projects).values({ id: "project", repoPath: root }).run();
		const process = trainingProcess();
		const started: string[] = [];
		const runs = new AnvilRuns(db as unknown as HostDb, root, (spec) => {
			started.push(spec.name);
			return process;
		});
		const spec = runSpecSchema.parse({
			version: 1,
			name: "Proposed",
			command: "python3",
		});
		const first = runs.propose("project", undefined, spec);
		expect(runs.find(first.id)).toBeUndefined();
		const approvedSpec = { ...spec, name: "Approved with edits" };
		await Promise.all([
			runs.approve(first.id, approvedSpec),
			runs.approve(first.id, approvedSpec),
		]);
		expect(started).toEqual(["Approved with edits"]);
		expect(runs.proposal(first.id)?.status).toBe("approved");
		expect(runs.find(first.id)?.spec).toEqual(approvedSpec);
		const second = runs.propose("project", undefined, spec);
		runs.decline(second.id);
		await runs.approve(second.id);
		expect(runs.find(second.id)).toBeUndefined();
		process.emit("close", 0);
		await runs.stop();
	} finally {
		sqlite.close();
		rmSync(root, { recursive: true, force: true });
	}
});

test("lists each run with the results it saved", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("scored"), "scored");
	runs.enqueue("project", spec("silent"), "silent");
	mkdirSync(join(host.root, "scored"), { recursive: true });
	writeFileSync(
		join(host.root, "scored", "metrics.json"),
		JSON.stringify({ val_loss: 0.5 }),
	);
	host.children[0]?.emit("close", 0);
	const metrics = new Map(
		(await runs.listWithMetrics()).map((run) => [run.id, run.metrics]),
	);
	expect(metrics.get("scored")).toEqual({ val_loss: 0.5 });
	expect(metrics.get("silent")).toBeNull();
});
