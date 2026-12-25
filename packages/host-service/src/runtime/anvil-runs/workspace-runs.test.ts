import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { runSpecSchema } from "@anvil/core";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { cancelWorkspaceRuns } from "./cancel-workspace-runs";
import { findRunWorkspacePath, findWorkspaceRuns } from "./workspace-runs";

type NewRun = typeof schema.anvilTrainingRuns.$inferInsert;

function setup() {
	const db = drizzle(new Database(":memory:"), { schema });
	migrate(db, {
		migrationsFolder: resolve(import.meta.dir, "../../../drizzle"),
	});
	db.insert(schema.projects).values({ id: "project", repoPath: "/repo" }).run();
	let createdAt = 0;
	return {
		db: db as unknown as HostDb,
		addRun(
			id: string,
			run: Partial<NewRun>,
			workspaceId: string | null = "ws",
		) {
			db.insert(schema.anvilTrainingRuns)
				.values({
					id,
					projectId: "project",
					spec: runSpecSchema.parse({ version: 1, name: id, command: "true" }),
					provenance: {
						workspaceId,
						commit: null,
						dirty: null,
						tree: null,
						code: null,
						snapshot: null,
					},
					status: "running",
					createdAt: createdAt++,
					...run,
				})
				.run();
		},
		setStatus(id: string, status: NewRun["status"]) {
			db.update(schema.anvilTrainingRuns)
				.set({ status })
				.where(eq(schema.anvilTrainingRuns.id, id))
				.run();
		},
		addWorkspace(
			id: string,
			row: Partial<typeof schema.workspaces.$inferInsert>,
		) {
			db.insert(schema.workspaces)
				.values({
					id,
					projectId: "project",
					worktreePath: `/${id}`,
					branch: id,
					type: "worktree",
					...row,
				} as typeof schema.workspaces.$inferInsert)
				.run();
		},
	};
}

const place = { kind: "ssh", machineId: "gpu" } as NewRun["place"];

test("finds the unfinished runs that need the files of a workspace", () => {
	const { db, addRun } = setup();
	addRun("waits", { status: "queued" });
	addRun("trains", {});
	addRun("done", { status: "succeeded" });
	addRun("on another machine", { place });
	addRun("waits for a machine", { status: "queued", place });
	addRun("other workspace", {}, "other");
	addRun("project checkout", {}, null);

	expect(findWorkspaceRuns(db, ["ws"]).map(({ name }) => name)).toEqual([
		"trains",
		"waits",
		"waits for a machine",
	]);
	expect(findWorkspaceRuns(db, [])).toEqual([]);
});

test("cancels queued runs first and waits until the running one stops", async () => {
	const { db, addRun, setStatus } = setup();
	addRun("trains", {});
	addRun("waits", { status: "queued" });
	const canceled: string[] = [];
	const count = await cancelWorkspaceRuns(
		db,
		{
			cancel(id) {
				canceled.push(id);
				setStatus(id, id === "waits" ? "canceled" : "canceling");
				if (id === "trains") queueMicrotask(() => setStatus(id, "canceled"));
				return undefined;
			},
		},
		"ws",
		{ pollMs: 0 },
	);
	expect(canceled).toEqual(["waits", "trains"]);
	expect(count).toBe(2);
	expect(findWorkspaceRuns(db, ["ws"])).toEqual([]);
});

test("a queued run keeps its folder in an archived workspace, not in a deleted one", () => {
	const { db, addWorkspace } = setup();
	const archivedAt = 1;
	addWorkspace("archived", { archivedAt, archiveReason: "user" });
	addWorkspace("deleted", { archivedAt, archiveReason: "deleted" });
	addWorkspace("checkout", {
		archivedAt,
		archiveReason: "deleted",
		type: "local",
	});
	const path = (id: string) => findRunWorkspacePath(db, "project", id);
	expect(path("archived")).toBe("/archived");
	expect(path("deleted")).toBeUndefined();
	expect(path("checkout")).toBe("/checkout");
});
