import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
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
