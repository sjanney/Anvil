import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { appRouter } from "../../trpc/router/router";
import type { HostServiceContext } from "../../types";
import { AnvilRuns } from "./anvil-runs";
import type { GpuDevice } from "./gpu";

async function evaluate(
	discoverGpus: () => Promise<GpuDevice[]>,
	tiny = false,
) {
	const root = mkdtempSync(join(tmpdir(), "anvil-eval-gpu-"));
	const sqlite = new Database(":memory:");
	try {
		const db = drizzle(sqlite, { schema });
		runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
		db.insert(schema.projects).values({ id: "project", repoPath: root }).run();
		// It never becomes ready, so the eval stays in the queue.
		const runs = new AnvilRuns(
			db as unknown as HostDb,
			root,
			undefined,
			new Promise(() => {}),
			{ discoverGpus, freeDiskBytes: () => null },
		);
		if (tiny)
			runs.checkpoints.modelSource = async () => ({
				tiny: { alphabet: ["a"], weights: [[0]] },
			});
		const api = appRouter.createCaller({
			isAuthenticated: true,
			isLocalCaller: true,
			runtime: { anvilRuns: runs },
			anvilRuns: runs,
			terminalAgentStore: { getChatOrTerminalAgent: () => undefined },
		} as unknown as HostServiceContext);
		const run = await api.anvilRuns.evaluate({
			id: crypto.randomUUID(),
			projectId: "project",
			name: "Eval",
			model: "org/model",
			examples: [{ prompt: "2 + 2", expected: "4" }],
		});
		return run?.spec.gpuCount;
	} finally {
		sqlite.close();
		rmSync(root, { recursive: true, force: true });
	}
}

const gpu = { index: 0, uuid: "GPU-a", name: "First" };

test("an eval asks for a GPU when the machine has one", async () => {
	expect(await evaluate(async () => [gpu])).toBe(1);
	expect(await evaluate(async () => [])).toBeUndefined();
});

test("an eval still starts when the GPUs cannot be read", async () => {
	const failing = async () => {
		throw new Error("nvidia-smi is slow");
	};
	expect(await evaluate(failing)).toBeUndefined();
});

test("the starter model needs no GPU", async () => {
	expect(await evaluate(async () => [gpu], true)).toBeUndefined();
});
