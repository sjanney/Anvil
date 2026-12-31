import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import { type HostDb, projects, workspaces } from "../../db";
import type { Run } from "./run-store";
import { TrainingError } from "./training-error";
import { findRunWorkspacePath } from "./workspace-runs";

/** The code that a run takes: a workspace of the project, or its main folder. */
export interface RunTarget {
	projectId: string;
	workspaceId?: string;
}

/** Finds the code of a project on this machine. */
export class ProjectFolders {
	constructor(private readonly db: HostDb) {}

	project(projectId: string) {
		return this.db
			.select({ repoPath: projects.repoPath })
			.from(projects)
			.where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
			.get()?.repoPath;
	}

	workspace(projectId: string, workspaceId: string) {
		return this.db
			.select({ path: workspaces.worktreePath })
			.from(workspaces)
			.where(
				and(
					eq(workspaces.id, workspaceId),
					eq(workspaces.projectId, projectId),
					isNull(workspaces.archivedAt),
				),
			)
			.get()?.path;
	}

	find({ projectId, workspaceId }: RunTarget) {
		return workspaceId
			? this.workspace(projectId, workspaceId)
			: this.project(projectId);
	}

	requireProject(
		projectId: string,
		message = "The project is unavailable on this host.",
	) {
		const cwd = this.project(projectId);
		if (!cwd) throw new TrainingError("NOT_FOUND", message);
		return cwd;
	}

	/** The checkout of a run now. Its workspace can be gone. */
	checkout(run: Run) {
		const workspaceId = run.provenance?.workspaceId ?? undefined;
		const workspace = workspaceId && this.workspace(run.projectId, workspaceId);
		if (workspace) return { cwd: workspace, workspaceId };
		return {
			cwd: this.requireProject(
				run.projectId,
				"The project of this run is unavailable on this host.",
			),
			workspaceId: undefined,
		};
	}

	/** The checkout that a run takes its code from when it starts. */
	source({ projectId, provenance }: Run) {
		const workspaceId = provenance?.workspaceId ?? null;
		const cwd = workspaceId
			? findRunWorkspacePath(this.db, projectId, workspaceId)
			: this.project(projectId);
		if (!cwd)
			throw new Error(
				"The project or workspace was removed before the run started.",
			);
		if (!existsSync(cwd))
			throw new Error(`The project folder does not exist: ${cwd}`);
		return cwd;
	}

	/**
	 * Where a run finds its data. A workspace is a Git worktree, so files that Git
	 * ignores are only in the main project folder.
	 */
	findData(target: RunTarget, path: string) {
		const main = this.project(target.projectId);
		const own = this.find(target);
		if (own && existsSync(resolve(own, path))) return path;
		if (main && existsSync(resolve(main, path))) return resolve(main, path);
		return null;
	}
}
