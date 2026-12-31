import { ne } from "drizzle-orm";
import { anvilTrainingRuns, projects, workspaces } from "../../db";
import { readCodeSpace } from "./code-space";
import type { RunContext } from "./run-context";
import { folderBytes } from "./storage";

const SHOWN_RUNS = 20;

/** What takes the disk of this machine. */
export class RunStorage {
	constructor(private readonly context: RunContext) {}

	/** The bytes that each run uses on this machine, the largest first. */
	async runSizes() {
		const { db, store } = this.context;
		const runs = db
			.select({ id: anvilTrainingRuns.id, spec: anvilTrainingRuns.spec })
			.from(anvilTrainingRuns)
			.all();
		const sizes = [];
		for (const { id, spec } of runs) {
			sizes.push({
				id,
				name: spec.name,
				seed: spec.seed ?? null,
				bytes: await folderBytes(store.path(id)),
			});
		}
		return sizes.sort((a, b) => b.bytes - a.bytes);
	}

	async summary() {
		const sizes = await this.runSizes();
		return {
			freeBytes: this.context.freeDiskBytes(),
			runsBytes: sizes.reduce((sum, { bytes }) => sum + bytes, 0),
			runs: sizes.filter(({ bytes }) => bytes > 0).slice(0, SHOWN_RUNS),
		};
	}

	/** The disk space of code. Not a part of `summary`, because it can take a minute. */
	codeSpace() {
		const { db } = this.context;
		const folders = db
			.select({
				id: workspaces.id,
				name: workspaces.name,
				branch: workspaces.branch,
				path: workspaces.worktreePath,
			})
			.from(workspaces)
			// A local workspace is the user's own checkout.
			.where(ne(workspaces.type, "local"))
			.all();
		const repos = db.select({ path: projects.repoPath }).from(projects).all();
		return readCodeSpace(
			folders.map(({ id, name, branch, path }) => ({
				id,
				name: name || branch,
				path,
			})),
			repos.map(({ path }) => path),
		);
	}
}
