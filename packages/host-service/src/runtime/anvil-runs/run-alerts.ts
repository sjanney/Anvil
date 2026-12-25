import { stat } from "node:fs/promises";
import { join } from "node:path";
import type { RunAlert, RunMetricSample, TrainingLimits } from "@anvil/core";
import { and, eq, sql } from "drizzle-orm";
import { anvilTrainingRuns, type HostDb } from "../../db";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { readRunProgress } from "./artifacts";
import { experimentBudget } from "./experiments";
import { LOG_METRICS_FILE } from "./log-metrics";
import { TrainingError } from "./training-error";

const MINUTE_MS = 60_000;
const CHECK_MS = 15_000;

/** Kept with the agent of the run, so both end together. */
type Alerted = TerminalAgentBinding & { alert?: RunAlert };

export interface AlertState {
	samples: RunMetricSample[];
	quietMs: number;
	activeMs: number;
	maxMs: number;
}

/** The part of the alert that is true now. Holds no text of the script. */
export function findAlert(
	alert: RunAlert,
	{ samples, quietMs, activeMs, maxMs }: AlertState,
): string | null {
	const step = samples.at(-1)?.step;
	if (alert.step !== undefined && step !== undefined && step >= alert.step)
		return `reached step ${step}`;
	const { metric, below, above } = alert;
	const value =
		metric === undefined
			? undefined
			: samples.flatMap(({ values }) => values[metric] ?? []).at(-1);
	if (
		value !== undefined &&
		((below !== undefined && value <= below) ||
			(above !== undefined && value >= above))
	)
		return `has ${JSON.stringify(metric)} at ${value}`;
	if (
		alert.quietMinutes !== undefined &&
		quietMs >= alert.quietMinutes * MINUTE_MS
	)
		return `wrote no new metrics for ${Math.floor(quietMs / MINUTE_MS)} minutes`;
	if (
		alert.timePercent !== undefined &&
		activeMs >= (maxMs * alert.timePercent) / 100
	)
		return `used ${Math.floor((activeMs / maxMs) * 100)}% of its time limit`;
	return null;
}

export const alertText = (run: { id: string; name: string }, reason: string) =>
	`[Anvil] Training run ${JSON.stringify(run.name)} (${run.id}) ${reason} and still runs. You asked for this message. Read it with run_get, then let it go on or stop it with run_cancel. Anvil sends another message when it ends.`;

/** Sends an agent the one message that it asked for during a run. */
export class RunAlerts {
	private readonly timer: NodeJS.Timeout;
	private checking = false;

	constructor(
		private readonly db: HostDb,
		private readonly options: {
			outputRoot: string;
			limits: () => Pick<TrainingLimits, "maxRunMinutes">;
			send: (recipient: TerminalAgentBinding, text: string) => void;
			checkMs?: number;
		},
	) {
		this.timer = setInterval(() => {
			if (this.checking) return;
			this.checking = true;
			void this.check()
				.catch((error) =>
					console.warn("[anvil-runs] could not check the alerts:", error),
				)
				.finally(() => {
					this.checking = false;
				});
		}, options.checkMs ?? CHECK_MS);
		this.timer.unref();
	}

	stop() {
		clearInterval(this.timer);
	}

	/** Replaces an earlier alert of this run. */
	async set(id: string, agent: TerminalAgentBinding, alert: RunAlert) {
		if (alert.metric !== undefined) {
			const { samples } = await readRunProgress(
				join(this.options.outputRoot, id),
			);
			const names = [
				...new Set(samples.flatMap(({ values }) => Object.keys(values))),
			].sort();
			if (names.length > 0 && !names.includes(alert.metric))
				throw new TrainingError(
					"PRECONDITION_FAILED",
					`This run does not write ${JSON.stringify(alert.metric)}. It writes: ${names.slice(0, 20).join(", ")}.`,
				);
		}
		const run = this.db
			.select({
				status: anvilTrainingRuns.status,
				notify: anvilTrainingRuns.notify,
			})
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.id, id))
			.get();
		if (!run) throw new TrainingError("NOT_FOUND", "Training run not found.");
		if (run.status !== "queued" && run.status !== "running")
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"This run has ended. Read it with run_get.",
			);
		if (run.notify && run.notify.terminalId !== agent.terminalId)
			throw new TrainingError(
				"CONFLICT",
				"Another agent started this run and gets its messages.",
			);
		this.save(id, { ...agent, alert });
	}

	async check(now = Date.now()) {
		const running = this.db
			.select({
				id: anvilTrainingRuns.id,
				spec: anvilTrainingRuns.spec,
				startedAt: anvilTrainingRuns.startedAt,
				activeMs: anvilTrainingRuns.activeMs,
				experimentId: anvilTrainingRuns.experimentId,
				notify: anvilTrainingRuns.notify,
			})
			.from(anvilTrainingRuns)
			.where(
				and(
					eq(anvilTrainingRuns.status, "running"),
					sql`json_extract(${anvilTrainingRuns.notify}, '$.alert') is not null`,
				),
			)
			.all();
		for (const run of running) {
			const { alert, ...recipient } = run.notify as Alerted;
			if (!alert) continue;
			const directory = join(this.options.outputRoot, run.id);
			const [{ samples }, wroteAt] = await Promise.all([
				readRunProgress(directory),
				lastMetricAt(directory),
			]);
			const { maxRunMinutes } = this.options.limits();
			const limitMs =
				Math.min(maxRunMinutes, run.spec.limits?.maxMinutes ?? maxRunMinutes) *
				MINUTE_MS;
			const reason = findAlert(alert, {
				samples,
				quietMs: now - Math.max(wroteAt, run.startedAt ?? now),
				activeMs: run.activeMs,
				maxMs: run.experimentId
					? Math.min(
							limitMs,
							run.activeMs + experimentBudget(this.db, run.experimentId).msLeft,
						)
					: limitMs,
			});
			// The run can end, or the agent can ask for something else, during the read.
			if (!reason || !this.take(run.id, alert, recipient)) continue;
			this.options.send(
				recipient,
				alertText({ id: run.id, name: run.spec.name }, reason),
			);
		}
	}

	private take(id: string, alert: RunAlert, recipient: TerminalAgentBinding) {
		const current = this.db
			.select({
				status: anvilTrainingRuns.status,
				notify: anvilTrainingRuns.notify,
			})
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.id, id))
			.get();
		const notify = current?.notify as Alerted | null | undefined;
		if (
			current?.status !== "running" ||
			JSON.stringify(notify?.alert) !== JSON.stringify(alert)
		)
			return false;
		this.save(id, recipient);
		return true;
	}

	private save(id: string, notify: Alerted) {
		this.db
			.update(anvilTrainingRuns)
			.set({ notify })
			.where(eq(anvilTrainingRuns.id, id))
			.run();
	}
}

async function lastMetricAt(directory: string) {
	const times = await Promise.all(
		["metrics.jsonl", LOG_METRICS_FILE].map((name) =>
			stat(join(directory, name)).then(
				({ mtimeMs }) => mtimeMs,
				() => 0,
			),
		),
	);
	return Math.max(...times);
}
