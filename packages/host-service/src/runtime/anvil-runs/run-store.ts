import { join } from "node:path";
import {
	activeRunStatuses,
	type RunStatus,
	unfinishedRunStatuses,
} from "@anvil/core";
import {
	and,
	asc,
	count,
	desc,
	eq,
	getTableColumns,
	inArray,
	isNotNull,
	type SQL,
	sql,
} from "drizzle-orm";
import { anvilExperiments, anvilTrainingRuns, type HostDb } from "../../db";
import type { CheckpointMarks } from "./checkpoints";
import { TrainingError } from "./training-error";

const { notify: _notify, ...runColumns } = getTableColumns(anvilTrainingRuns);

export type StoredRun = typeof anvilTrainingRuns.$inferSelect;
/** A run as others see it, without the agent that it wakes. */
export type Run = Omit<StoredRun, "notify">;
export type RunLog = Pick<StoredRun, "logTail" | "logTruncated">;

/** Every read and write of the runs table that more than one part needs. */
export class RunStore {
	constructor(
		private readonly db: HostDb,
		private readonly outputRoot: string,
		/** The log of a run that trains now, which is newer than the saved one. */
		private readonly liveLog: (id: string) => RunLog | undefined,
	) {}

	/** The folder that holds the files of a run. */
	path(id: string, ...parts: string[]) {
		return join(this.outputRoot, id, ...parts);
	}

	find(id: string): Run | undefined {
		const run = this.db
			.select(runColumns)
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.id, id))
			.get();
		return run && { ...run, ...this.liveLog(id) };
	}

	require(id: string): Run {
		const run = this.find(id);
		if (!run) throw new TrainingError("NOT_FOUND", "Training run not found.");
		return run;
	}

	/** With the agent that it wakes. */
	stored(id: string): StoredRun | undefined {
		return this.where(eq(anvilTrainingRuns.id, id))[0];
	}

	where(condition: SQL | undefined): StoredRun[] {
		return this.db.select().from(anvilTrainingRuns).where(condition).all();
	}

	/** The runs that wait, the oldest first. */
	queued(): StoredRun[] {
		return this.db
			.select()
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.status, "queued"))
			.orderBy(asc(anvilTrainingRuns.createdAt), sql`rowid`)
			.all();
	}

	/** What each unfinished run needs. */
	unfinished() {
		return this.db
			.select({
				id: anvilTrainingRuns.id,
				spec: anvilTrainingRuns.spec,
				configuration: anvilTrainingRuns.configuration,
				place: anvilTrainingRuns.place,
			})
			.from(anvilTrainingRuns)
			.where(inArray(anvilTrainingRuns.status, unfinishedRunStatuses))
			.all();
	}

	idsWith(statuses: readonly RunStatus[], projectId?: string) {
		return this.db
			.select({ id: anvilTrainingRuns.id })
			.from(anvilTrainingRuns)
			.where(
				and(
					inArray(anvilTrainingRuns.status, statuses),
					projectId ? eq(anvilTrainingRuns.projectId, projectId) : undefined,
				),
			)
			.all()
			.map(({ id }) => id);
	}

	/** How many runs wait, and how many are active. */
	counts() {
		const totals = new Map(
			this.db
				.select({ status: anvilTrainingRuns.status, total: count() })
				.from(anvilTrainingRuns)
				.where(inArray(anvilTrainingRuns.status, unfinishedRunStatuses))
				.groupBy(anvilTrainingRuns.status)
				.all()
				.map(({ status, total }) => [status, total]),
		);
		return {
			queued: totals.get("queued") ?? 0,
			active: activeRunStatuses.reduce(
				(sum, status) => sum + (totals.get(status) ?? 0),
				0,
			),
		};
	}

	/** The newest runs. The pinned ones come too, however old they are. */
	list(limit = 100, withPinned = false) {
		const newest = this.rows(undefined, limit);
		if (!withPinned || newest.length < limit) return newest;
		const known = new Set(newest.map(({ id }) => id));
		const pinned = this.rows(isNotNull(anvilTrainingRuns.pinnedAt), limit);
		return [...newest, ...pinned.filter(({ id }) => !known.has(id))];
	}

	private rows(where: SQL | undefined, limit: number) {
		return this.db
			.select({
				id: anvilTrainingRuns.id,
				projectId: anvilTrainingRuns.projectId,
				spec: anvilTrainingRuns.spec,
				configuration: anvilTrainingRuns.configuration,
				status: anvilTrainingRuns.status,
				createdAt: anvilTrainingRuns.createdAt,
				startedAt: anvilTrainingRuns.startedAt,
				finishedAt: anvilTrainingRuns.finishedAt,
				exitCode: anvilTrainingRuns.exitCode,
				stopReason: anvilTrainingRuns.stopReason,
				parentRunId: anvilTrainingRuns.parentRunId,
				experimentId: anvilTrainingRuns.experimentId,
				assignedGpuIds: anvilTrainingRuns.assignedGpuIds,
				place: anvilTrainingRuns.place,
				startedBy: anvilTrainingRuns.startedBy,
				usdPerHour: anvilTrainingRuns.usdPerHour,
				billedUsd: anvilTrainingRuns.billedUsd,
				contactLostAt: anvilTrainingRuns.contactLostAt,
				tags: anvilTrainingRuns.tags,
				pinnedAt: anvilTrainingRuns.pinnedAt,
				archivedAt: anvilTrainingRuns.archivedAt,
				hasSavedCode:
					sql`json_extract(${anvilTrainingRuns.provenance}, '$.snapshot') is not null`.mapWith(
						Boolean,
					),
			})
			.from(anvilTrainingRuns)
			.where(where)
			.orderBy(desc(anvilTrainingRuns.createdAt), desc(anvilTrainingRuns.id))
			.limit(limit)
			.all();
	}

	/** The checkpoints that a person keeps, and the goal that decides the best one. */
	marks(id: string): CheckpointMarks {
		const run = this.db
			.select({
				kept: anvilTrainingRuns.keptCheckpoints,
				metric: anvilExperiments.metric,
				direction: anvilExperiments.direction,
			})
			.from(anvilTrainingRuns)
			.leftJoin(
				anvilExperiments,
				eq(anvilTrainingRuns.experimentId, anvilExperiments.id),
			)
			.where(eq(anvilTrainingRuns.id, id))
			.get();
		return {
			kept: run?.kept ?? [],
			goal:
				run?.metric && run.direction
					? { metric: run.metric, direction: run.direction }
					: undefined,
		};
	}

	/** Puts a run in the queue. `db` can be a transaction. */
	queue(
		run: Omit<typeof anvilTrainingRuns.$inferInsert, "status" | "createdAt">,
		db: Pick<HostDb, "insert"> = this.db,
	) {
		db.insert(anvilTrainingRuns)
			.values({ ...run, status: "queued", createdAt: Date.now() })
			.run();
	}

	update(id: string, values: Partial<StoredRun>) {
		this.updateWhere(eq(anvilTrainingRuns.id, id), values);
	}

	updateWhere(condition: SQL | undefined, values: Partial<StoredRun>) {
		return this.db
			.update(anvilTrainingRuns)
			.set(values)
			.where(condition)
			.returning({ id: anvilTrainingRuns.id })
			.all()
			.map(({ id }) => id);
	}

	delete(id: string) {
		this.db.delete(anvilTrainingRuns).where(eq(anvilTrainingRuns.id, id)).run();
	}
}
