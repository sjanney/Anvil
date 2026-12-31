import {
	type Charge,
	type Costs,
	DEFAULT_SPENDING_LIMITS,
	MINUTE_MS,
	maxRunUsd,
	type ProviderId,
	paidMachineMinutes,
	type SpendingLimits,
	spendingProblem,
} from "@anvil/core";
import { and, desc, eq, gte, isNotNull, isNull, lte, or } from "drizzle-orm";
import {
	anvilCharges,
	anvilTrainingRuns,
	type HostDb,
	hostSettings,
} from "../../db";
import { TrainingError } from "../anvil-runs/training-error";

const HOUR_MS = 3_600_000;

export type StoredCharge = typeof anvilCharges.$inferSelect;

function monthStart(now: number) {
	const date = new Date(now);
	return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
}

const dollars = (usd: number) => `$${usd.toFixed(2)}`;

/** What rented machines cost, and the limits that a person set on it. */
export class AnvilSpending {
	/** Runs whose machine waits in the queue of a provider, which costs nothing. */
	private readonly waiting = new Set<string>();

	constructor(private readonly db: HostDb) {}

	private chargeUsd(charge: StoredCharge, now: number) {
		if (charge.billedUsd !== null) return charge.billedUsd;
		if (charge.finishedAt === null && this.waiting.has(charge.runId)) return 0;
		// A machine that is still marked as on stops itself after its longest time.
		const ms =
			charge.finishedAt === null
				? Math.min(now - charge.startedAt, charge.maxMinutes * MINUTE_MS)
				: charge.finishedAt - charge.startedAt;
		return (charge.usdPerHour * Math.max(0, ms)) / HOUR_MS;
	}

	limits(): SpendingLimits {
		return (
			this.db
				.select({ limits: hostSettings.spendingLimits })
				.from(hostSettings)
				.where(eq(hostSettings.id, 1))
				.get()?.limits ?? DEFAULT_SPENDING_LIMITS
		);
	}

	setLimits(spendingLimits: SpendingLimits) {
		this.db
			.insert(hostSettings)
			.values({ id: 1, spendingLimits })
			.onConflictDoUpdate({
				target: hostSettings.id,
				set: { spendingLimits },
			})
			.run();
		return this.limits();
	}

	/** What queued runs and machines that are on can still add. */
	private reserved(now: number, exceptRunId?: string) {
		const queued = this.db
			.select({
				id: anvilTrainingRuns.id,
				spec: anvilTrainingRuns.spec,
				usdPerHour: anvilTrainingRuns.usdPerHour,
			})
			.from(anvilTrainingRuns)
			.where(
				and(
					eq(anvilTrainingRuns.status, "queued"),
					isNotNull(anvilTrainingRuns.usdPerHour),
				),
			)
			.all()
			.filter(({ id }) => id !== exceptRunId)
			.reduce(
				(sum, { spec, usdPerHour }) =>
					sum +
					maxRunUsd(
						usdPerHour ?? 0,
						paidMachineMinutes(spec.limits?.maxMinutes ?? 0),
					),
				0,
			);
		return this.openCharges().reduce(
			(sum, charge) =>
				sum +
				Math.max(
					0,
					maxRunUsd(charge.usdPerHour, charge.maxMinutes) -
						this.chargeUsd(charge, now),
				),
			queued,
		);
	}

	private monthCharges(now: number) {
		return this.db
			.select()
			.from(anvilCharges)
			.where(
				or(
					gte(anvilCharges.startedAt, monthStart(now)),
					isNull(anvilCharges.finishedAt),
				),
			)
			.orderBy(desc(anvilCharges.startedAt))
			.all();
	}

	costs(now = Date.now()): Costs {
		const charges = this.monthCharges(now).map((stored): Charge => {
			const { maxMinutes, billedUsd, remoteId, ...charge } = stored;
			return {
				...charge,
				usd: this.chargeUsd(stored, now),
				confirmed: billedUsd !== null,
			};
		});
		return {
			monthStart: monthStart(now),
			spentUsd: charges.reduce((sum, { usd }) => sum + usd, 0),
			reservedUsd: this.reserved(now),
			limits: this.limits(),
			charges,
		};
	}

	/**
	 * Throws when a paid run does not fit. It does not wait, so a caller that
	 * writes the run in the same tick cannot be overtaken by another one.
	 */
	assertFits(usdPerHour: number, maxMinutes: number, exceptRunId?: string) {
		const now = Date.now();
		const limits = this.limits();
		const spentUsd = this.monthCharges(now).reduce(
			(sum, charge) => sum + this.chargeUsd(charge, now),
			0,
		);
		const reservedUsd = this.reserved(now, exceptRunId);
		const maxUsd = maxRunUsd(usdPerHour, paidMachineMinutes(maxMinutes));
		const problem = spendingProblem(maxUsd, {
			spentUsd,
			reservedUsd,
			limits,
		});
		if (!problem) return;
		const cost = `This run can cost up to ${dollars(maxUsd)}, boot and copy time included`;
		throw new TrainingError(
			"PRECONDITION_FAILED",
			{
				no_limit:
					"Paid runs are off. Set a limit for one run and for one month in Compute first.",
				run_limit: `${cost}. That is more than your limit of ${dollars(limits.maxUsdPerRun)} for one run.`,
				month_limit: `${cost}. With ${dollars(spentUsd)} spent and ${dollars(reservedUsd)} reserved, it does not fit your limit of ${dollars(limits.maxUsdPerMonth)} for the month.`,
			}[problem],
		);
	}

	open(charge: Omit<StoredCharge, "finishedAt" | "billedUsd" | "remoteId">) {
		this.db.insert(anvilCharges).values(charge).onConflictDoNothing().run();
	}

	find(runId: string) {
		return this.db
			.select()
			.from(anvilCharges)
			.where(eq(anvilCharges.runId, runId))
			.get();
	}

	openCharges() {
		return this.db
			.select()
			.from(anvilCharges)
			.where(isNull(anvilCharges.finishedAt))
			.all();
	}

	/** Ended rentals that have no confirmed amount yet. */
	unbilled(endedAfter: number, endedBefore: number) {
		return this.db
			.select()
			.from(anvilCharges)
			.where(
				and(
					isNull(anvilCharges.billedUsd),
					isNotNull(anvilCharges.remoteId),
					gte(anvilCharges.finishedAt, endedAfter),
					lte(anvilCharges.finishedAt, endedBefore),
				),
			)
			.all();
	}

	hasCharges(provider: ProviderId) {
		return !!this.db
			.select({ id: anvilCharges.runId })
			.from(anvilCharges)
			.where(eq(anvilCharges.provider, provider))
			.limit(1)
			.get();
	}

	/** The provider made the machine. */
	rented(runId: string, remoteId: string, usdPerHour?: number) {
		this.db
			.update(anvilCharges)
			.set({ remoteId, ...(usdPerHour && { usdPerHour }) })
			.where(eq(anvilCharges.runId, runId))
			.run();
		this.db
			.update(anvilTrainingRuns)
			.set({ remoteId })
			.where(eq(anvilTrainingRuns.id, runId))
			.run();
	}

	/** The machine waits in a queue. Its charge starts later. */
	wait(runId: string) {
		this.waiting.add(runId);
	}

	/** The provider charges since this time, and not since the run started. */
	restart(runId: string, startedAt: number) {
		this.waiting.delete(runId);
		this.db
			.update(anvilCharges)
			.set({ startedAt })
			.where(
				and(eq(anvilCharges.runId, runId), isNull(anvilCharges.finishedAt)),
			)
			.run();
	}

	/** The machine is off. A run that never got one costs nothing. */
	close(runId: string, finishedAt = Date.now()) {
		this.waiting.delete(runId);
		const charge = this.find(runId);
		if (!charge || charge.finishedAt !== null) return;
		if (charge.remoteId === null)
			this.db.delete(anvilCharges).where(eq(anvilCharges.runId, runId)).run();
		else
			this.db
				.update(anvilCharges)
				.set({
					finishedAt: Math.min(
						finishedAt,
						charge.startedAt + charge.maxMinutes * MINUTE_MS,
					),
				})
				.where(eq(anvilCharges.runId, runId))
				.run();
	}

	/** The machine never left the queue. A later bill still corrects the amount. */
	closeUnused(runId: string) {
		const charge = this.find(runId);
		if (charge) this.close(runId, charge.startedAt);
	}

	bill(runId: string, billedUsd: number) {
		this.db
			.update(anvilCharges)
			.set({ billedUsd })
			.where(eq(anvilCharges.runId, runId))
			.run();
		this.db
			.update(anvilTrainingRuns)
			.set({ billedUsd })
			.where(eq(anvilTrainingRuns.id, runId))
			.run();
	}
}
