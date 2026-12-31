import { type UnfinishedRunStatus, unfinishedRunStatuses } from "@anvil/core";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { HostDb } from "../../db/index.ts";
import { anvilTrainingRuns, workspaces } from "../../db/schema.ts";
import { notTombstoned } from "../../workspaces/archive-state.ts";

export interface WorkspaceRun {
	id: string;
	name: string;
	workspaceId: string;
	status: UnfinishedRunStatus;
}

/**
 * Unfinished runs that need the files of these workspaces. A run that already
 * trains on another machine has its own copy, so it is not one of them.
 */
export function findWorkspaceRuns(
	db: HostDb,
	workspaceIds: string[],
): WorkspaceRun[] {
	if (workspaceIds.length === 0) return [];
	const workspaceId = sql<string>`json_extract(${anvilTrainingRuns.provenance}, '$.workspaceId')`;
	return db
		.select({
			id: anvilTrainingRuns.id,
			spec: anvilTrainingRuns.spec,
			status: anvilTrainingRuns.status,
			createdAt: anvilTrainingRuns.createdAt,
			workspaceId,
		})
		.from(anvilTrainingRuns)
		.where(
			and(
				inArray(workspaceId, workspaceIds),
				inArray(anvilTrainingRuns.status, unfinishedRunStatuses),
				or(
					eq(anvilTrainingRuns.status, "queued"),
					isNull(anvilTrainingRuns.place),
				),
			),
		)
		.all()
		.sort(
			// The run that trains now comes first.
			(a, b) =>
				Number(a.status === "queued") - Number(b.status === "queued") ||
				a.createdAt - b.createdAt,
		)
		.map(({ spec, status, createdAt: _createdAt, ...run }) => ({
			...run,
			name: spec.name,
			status: status as WorkspaceRun["status"],
		}));
}

/**
 * The checkout for a run that waited. An archived workspace keeps its files, and
 * so does a deleted one that used the checkout of the project.
 */
export function findRunWorkspacePath(
	db: HostDb,
	projectId: string,
	workspaceId: string,
) {
	return db
		.select({ path: workspaces.worktreePath })
		.from(workspaces)
		.where(
			and(
				eq(workspaces.id, workspaceId),
				eq(workspaces.projectId, projectId),
				or(notTombstoned, eq(workspaces.type, "local")),
			),
		)
		.get()?.path;
}
