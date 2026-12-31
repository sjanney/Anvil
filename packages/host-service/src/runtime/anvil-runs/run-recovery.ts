import type { RunStatus } from "@anvil/core";
import { and, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { anvilTrainingRuns } from "../../db";
import { STOP_GRACE_MS } from "./local-process";
import type { RunContext } from "./run-context";
import { appendLog } from "./run-log";
import type { EndedStatus, RunNotices } from "./run-notices";
import type { StrayCheckpoints } from "./stray-checkpoints";
import { isAlive, previousSupervisors } from "./supervisor-pids";

/** The run ended, but Anvil still has to copy its checkpoints. */
export const SEARCH_PENDING = 0;
/** How long the output of an ended process can still arrive. */
export const OUTPUT_DRAIN_MS = 500;
const SUPERVISOR_POLL_MS = 100;

/** Closes the runs of an earlier host, and keeps their checkpoints, before the queue starts. */
export class RunRecovery {
	private readonly abandoned: string[];
	private readonly done = Promise.withResolvers<void>();
	private copying: Promise<void> | undefined;
	private stopped = false;

	constructor(
		private readonly context: RunContext,
		private readonly notices: RunNotices,
		private readonly strays: StrayCheckpoints,
		private readonly onReady: () => void,
	) {
		this.close("running", "interrupted");
		this.abandoned = [
			...this.close("canceling", "failed", true),
			...this.close("canceling", "canceled"),
		];
	}

	start(environmentReady?: Promise<unknown>) {
		const previous = previousSupervisors(this.context.outputRoot);
		if (environmentReady || previous.length > 0)
			void this.startAfter(environmentReady, previous);
		else this.copyThenOpen();
	}

	stop() {
		this.stopped = true;
		this.done.resolve();
	}

	/** After a restart, a run can have newer checkpoints than the ones saved with it. */
	async settled(id: string) {
		if (this.unsearched().some((run) => run.id === id)) await this.done.promise;
	}

	/** Waits for the copies that are under way. */
	async copies() {
		await this.copying;
	}

	private async startAfter(
		environmentReady: Promise<unknown> | undefined,
		previous: number[],
	) {
		await environmentReady?.catch(() => {});
		// The pid can belong to an unrelated process after a reboot, so limit the wait.
		const deadline = Date.now() + STOP_GRACE_MS + OUTPUT_DRAIN_MS;
		while (previous.some(isAlive) && Date.now() < deadline) {
			await new Promise((resolve) => setTimeout(resolve, SUPERVISOR_POLL_MS));
		}
		if (!this.stopped) this.copyThenOpen();
	}

	private copyThenOpen() {
		const copies = this.search();
		if (copies.length === 0) return this.open();
		// Before a queued run can write over them.
		this.copying = (async () => {
			for (const copy of copies) if (!this.stopped) await copy();
		})()
			.catch((error) =>
				console.warn("[anvil-runs] could not keep the checkpoints:", error),
			)
			.finally(() => {
				this.copying = undefined;
				if (!this.stopped) this.open();
			});
	}

	private open() {
		this.done.resolve();
		this.onReady();
	}

	private close(from: RunStatus, to: EndedStatus, stoppedByAnvil = false) {
		const closed = this.context.store.updateWhere(
			and(
				eq(anvilTrainingRuns.status, from),
				// A run on another machine goes on without this host.
				isNull(anvilTrainingRuns.place),
				stoppedByAnvil ? isNotNull(anvilTrainingRuns.stopReason) : undefined,
			),
			{ status: to, finishedAt: Date.now() },
		);
		for (const id of closed) this.notices.ended(id, to);
		return closed;
	}

	/** Local runs that ended while no host could look for their checkpoints. */
	private unsearched() {
		return this.context.store.where(
			and(
				isNull(anvilTrainingRuns.place),
				isNotNull(anvilTrainingRuns.startedAt),
				or(
					eq(anvilTrainingRuns.checkpointsSearchedAt, SEARCH_PENDING),
					and(
						isNull(anvilTrainingRuns.checkpointsSearchedAt),
						or(
							eq(anvilTrainingRuns.status, "interrupted"),
							inArray(anvilTrainingRuns.id, this.abandoned),
						),
					),
				),
			),
		);
	}

	/** Looks for the checkpoints of those runs, and returns the copies to make. */
	private search() {
		return this.unsearched().flatMap((run) => {
			const save = (notes: string[]) => {
				const log = { logTail: run.logTail, logTruncated: run.logTruncated };
				appendLog(log, notes.join(""));
				this.context.store.update(run.id, {
					checkpointsSearchedAt: Date.now(),
					...log,
				});
			};
			try {
				const { found, notes } = this.strays.ofEnded(run);
				if (found.length === 0) {
					save(notes);
					return [];
				}
				return async () =>
					save([await this.strays.keep(run.id, found), ...notes]);
			} catch (error) {
				console.warn("[anvil-runs] could not look for checkpoints:", error);
				return [];
			}
		});
	}
}
