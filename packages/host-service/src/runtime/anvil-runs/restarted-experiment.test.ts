import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { createExperimentContinuer } from "./restarted-experiment";

const MINUTE = 60_000;
const NOW = 1_000 * MINUTE;
const chat = {
	sessionId: "chat",
	harnessSessionId: "conversation",
	interrupted: true,
	cutAt: NOW,
};

let root: string;
let sqlite: Database;
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "anvil-continue-"));
	sqlite = new Database(":memory:");
});
afterEach(() => {
	sqlite.close();
	rmSync(root, { recursive: true, force: true });
});

function setup(status: "active" | "finished" = "active") {
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	db.insert(schema.anvilExperiments)
		.values({
			id: "experiment",
			projectId: "project",
			goal: "Beat it",
			metric: "loss",
			direction: "min",
			maxRuns: 9,
			maxMinutes: 60,
			status,
			createdAt: 1,
		})
		.run();
	db.insert(schema.anvilTrainingRuns)
		.values({
			id: "run",
			projectId: "project",
			experimentId: "experiment",
			spec: { version: 1, name: "Run", command: "true", args: [] },
			status: "interrupted",
			createdAt: 1,
			notify: {
				terminalId: "terminal",
				workspaceId: "workspace",
				agentId: "claude",
				agentSessionId: "conversation",
				startedAt: 1,
				lastEventAt: 1,
				lastEventType: "Start",
			},
		} as never)
		.run();
	return createExperimentContinuer({
		db: db as unknown as HostDb,
		statePath: join(root, "state.json"),
	});
}

test("continues the agent of an active experiment, and warns about a second run", () => {
	const text = setup()({ ...chat, cutAt: NOW - MINUTE }, NOW);
	expect(text).toContain('"Beat it" (experiment)');
	expect(text).toContain("Do not start it a second time");
});

test("asks after a second restart, so a crash cannot repeat all night", () => {
	const next = setup();
	expect(next(chat, NOW)).not.toBeNull();
	expect(next(chat, NOW + 2 * MINUTE)).toBeNull();
	expect(
		next({ ...chat, cutAt: NOW + 60 * MINUTE }, NOW + 61 * MINUTE),
	).not.toBeNull();
});

test("leaves every other chat to the user", () => {
	const next = setup();
	expect(next({ ...chat, interrupted: false }, NOW)).toBeNull();
	expect(
		next({ ...chat, sessionId: "b", harnessSessionId: "b" }, NOW),
	).toBeNull();
	expect(next({ ...chat, cutAt: NOW - 60 * MINUTE }, NOW)).toBeNull();
	expect(next({ ...chat, cutAt: undefined }, NOW)).toBeNull();
});

test("a finished experiment does not continue", () => {
	expect(setup("finished")(chat, NOW)).toBeNull();
});
