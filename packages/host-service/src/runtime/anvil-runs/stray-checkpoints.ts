import { statSync } from "node:fs";
import { sep } from "node:path";
import { GIB } from "@anvil/core";
import { and, gte, isNotNull, isNull, ne, or } from "drizzle-orm";
import { anvilTrainingRuns } from "../../db";
import {
	type FoundCheckpoint,
	findCheckpoints,
	keepCheckpoints,
} from "./found-checkpoints";
import { ENDED_FILE, STOP_GRACE_MS } from "./local-process";
import type { RunContext } from "./run-context";
import type { StoredRun } from "./run-store";

/** A file system can record a time a little after the clock of this process. */
const END_SLACK_MS = 2000;

/** The checkpoints that scripts save outside their run folders. */
export class StrayCheckpoints {
	constructor(private readonly context: RunContext) {}

	/** The checkpoints that the script of an ended run left behind. */
	ofEnded(run: StoredRun) {
		return this.search(
			run.id,
			this.root(run),
			run.startedAt ?? 0,
			this.endedAt(run),
		);
	}

	/**
	 * The checkpoints that the script of a run saved outside its run folder. One
	 * written while another run used the same folder has no known owner, so it stays.
	 */
	search(id: string, root: string, since: number, until?: number) {
		const runDir = this.context.store.path(id);
		const isKept = (path: string) =>
			["checkpoints", "source"].some((name) =>
				(path + sep).startsWith(this.context.store.path(id, name) + sep),
			);
		const others = this.neighbours(id, since);
		const unclear = new Map<string, string[]>();
		const found = findCheckpoints(root, since, until).filter((checkpoint) => {
			const other = others.find(
				({ root, from, to }) =>
					checkpoint.path.startsWith(root + sep) &&
					checkpoint.written >= from &&
					checkpoint.written <= to,
			);
			if (other)
				unclear.set(other.name, [
					...(unclear.get(other.name) ?? []),
					checkpoint.path,
				]);
			return !other;
		});
		found.push(
			...findCheckpoints(runDir, since, until).filter(
				({ path }) => !isKept(path),
			),
		);
		const notes = [...unclear].map(
			([name, paths]) =>
				`[anvil] Did not take ${paths.length} checkpoint(s): the run "${name}" used the same folder when they were written, so Anvil cannot tell which run saved them. They are still in: ${paths.join(", ")}\n`,
		);
		const links = found.reduce((sum, { links }) => sum + links, 0);
		if (links > 0)
			notes.push(
				`[anvil] Did not copy ${links} symbolic link(s) in the checkpoints.\n`,
			);
		return { found, notes };
	}

	/** Copies them into the run folder, and says so for the log of the run. */
	async keep(id: string, found: FoundCheckpoint[]) {
		const { store, settings, freeDiskBytes } = this.context;
		const free = freeDiskBytes();
		const reserve = (settings.limits().minFreeDiskGiB * GIB) / 2;
		const kept = await keepCheckpoints(
			store.path(id),
			found,
			free === null ? null : free - reserve,
		);
		return kept.length === found.length
			? `[anvil] Saved ${kept.length} checkpoint(s) with the run.\n`
			: `[anvil] Saved ${kept.length} of ${found.length} checkpoints with the run. The others stay in the project folder because the disk is almost full or a checkpoint of that name is there.\n`;
	}

	/** The other local runs that can have written since then, and where. */
	private neighbours(id: string, since: number) {
		return (
			this.context.store
				.where(
					and(
						isNull(anvilTrainingRuns.place),
						isNotNull(anvilTrainingRuns.startedAt),
						ne(anvilTrainingRuns.id, id),
						// Only a run that was active since then can have written one.
						or(
							isNull(anvilTrainingRuns.finishedAt),
							gte(anvilTrainingRuns.finishedAt, since - STOP_GRACE_MS),
						),
					),
				)
				// The built-in recipes save only in their own run folder.
				.filter(
					({ configuration }) =>
						!configuration || configuration.recipe === "project-script",
				)
				.flatMap((other) => {
					try {
						return [
							{
								name: other.spec.name,
								root: this.root(other),
								from: other.startedAt ?? 0,
								to:
									other.finishedAt === null
										? Number.POSITIVE_INFINITY
										: this.endedAt(other) - END_SLACK_MS,
							},
						];
					} catch {
						return [];
					}
				})
		);
	}

	/** An exact rerun trains in its own copy of the code. */
	private root(run: StoredRun) {
		const { store, folders } = this.context;
		return run.provenance?.exact
			? store.path(run.id, "source")
			: folders.source(run);
	}

	/** The latest time at which the script of an ended run can have written. */
	private endedAt({ id, status, finishedAt }: StoredRun) {
		try {
			return (
				statSync(this.context.store.path(id, ENDED_FILE)).mtimeMs + END_SLACK_MS
			);
		} catch {
			// The script had this long to save after the host let go of it.
			const grace = status === "interrupted" ? STOP_GRACE_MS : 0;
			return (finishedAt ?? Date.now()) + grace + END_SLACK_MS;
		}
	}
}
