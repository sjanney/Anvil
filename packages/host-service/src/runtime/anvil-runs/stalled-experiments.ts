import { MINUTE_MS, unfinishedRunStatuses } from "@anvil/core";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
	anvilAgentMessages,
	anvilExperiments,
	anvilRunProposals,
	anvilTrainingRuns,
	type HostDb,
} from "../../db";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { type Experiment, experimentBudget } from "./experiments";

const IDLE_MS = 30 * MINUTE_MS;
/** Do not wake an agent for work that everybody has forgotten. */
const MAX_IDLE_MS = 24 * 60 * MINUTE_MS;
const CHECK_MS = 5 * MINUTE_MS;

/** Kept with the last run, so an agent is asked once, also after a restart. */
type Notified = TerminalAgentBinding & { askedAt?: number };

type Budget = Pick<ReturnType<typeof experimentBudget>, "runsLeft" | "msLeft">;

export function stalledText(
	{ id, goal }: Pick<Experiment, "id" | "goal">,
	{ runsLeft, msLeft }: Budget,
) {
	const minutesLeft = Math.floor(msLeft / MINUTE_MS);
	return [
		`[Anvil] Experiment ${JSON.stringify(goal)} (${id}) is still active, but nothing runs and you are idle.`,
		runsLeft > 0 && minutesLeft > 0
			? `It has ${runsLeft} runs and ${minutesLeft} minutes left. Read it with experiment_get, then start the next run, or end it with experiment_finish.`
			: "Its budget is used. Read it with experiment_get, then end it with experiment_finish.",
		"If you wait for an answer from the user, do nothing.",
	].join(" ");
}

/** Finds experiments that nobody continues. Asks the agent once, then tells the user. */
export class ExperimentWatch {
	private readonly timer: NodeJS.Timeout;
	private stalled = new Map<string, number>();

	constructor(
		private readonly db: HostDb,
		private readonly options: {
			getAgent: (
				recipient: TerminalAgentBinding,
			) => TerminalAgentBinding | undefined;
			send: (recipient: TerminalAgentBinding, text: string) => void;
			checkMs?: number;
		},
	) {
		this.timer = setInterval(() => {
			try {
				this.check();
			} catch (error) {
				console.warn("[anvil-runs] could not check the experiments:", error);
			}
		}, options.checkMs ?? CHECK_MS);
		this.timer.unref();
	}

	stop() {
		clearInterval(this.timer);
	}

	/** Since when nothing happens in an experiment that needs the user. */
	stalledAt(experimentId: string) {
		return this.stalled.get(experimentId) ?? null;
	}

	check(now = Date.now()) {
		const stalled = new Map<string, number>();
		const active = this.db
			.select()
			.from(anvilExperiments)
			.where(eq(anvilExperiments.status, "active"))
			.all();
		for (const experiment of active) {
			const since = this.checkOne(experiment, now);
			if (since !== undefined) stalled.set(experiment.id, since);
		}
		this.stalled = stalled;
	}

	private checkOne(experiment: Experiment, now: number) {
		if (this.hasWork(experiment.id)) return undefined;
		const last = this.db
			.select({
				id: anvilTrainingRuns.id,
				finishedAt: anvilTrainingRuns.finishedAt,
				notify: anvilTrainingRuns.notify,
			})
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.experimentId, experiment.id))
			.orderBy(
				desc(anvilTrainingRuns.finishedAt),
				desc(anvilTrainingRuns.createdAt),
			)
			.limit(1)
			.get();
		const recipient: Notified | null | undefined = last?.notify;
		const agent = recipient ? this.options.getAgent(recipient) : undefined;
		if (agent?.lastEventType === "Start") return undefined;

		const lastWorkAt = Math.max(experiment.createdAt, last?.finishedAt ?? 0);
		const askedAt = recipient?.askedAt;
		const idleMs =
			now - Math.max(lastWorkAt, agent?.lastEventAt ?? 0, askedAt ?? 0);
		if (idleMs < IDLE_MS) return undefined;
		if (
			!last ||
			!recipient ||
			!agent ||
			// It waits for the user, who must know.
			agent.lastEventType === "PermissionRequest" ||
			askedAt !== undefined ||
			idleMs > MAX_IDLE_MS
		)
			return lastWorkAt;

		if (this.hasMessage(recipient)) return undefined;
		const notify: Notified = { ...recipient, askedAt: now };
		this.db
			.update(anvilTrainingRuns)
			.set({ notify })
			.where(eq(anvilTrainingRuns.id, last.id))
			.run();
		this.options.send(
			recipient,
			stalledText(experiment, experimentBudget(this.db, experiment.id)),
		);
		return undefined;
	}

	/** A proposal counts too: the user already sees that it waits for them. */
	private hasWork(experimentId: string) {
		const run = this.db
			.select({ id: anvilTrainingRuns.id })
			.from(anvilTrainingRuns)
			.where(
				and(
					eq(anvilTrainingRuns.experimentId, experimentId),
					inArray(anvilTrainingRuns.status, unfinishedRunStatuses),
				),
			)
			.limit(1)
			.get();
		if (run) return true;
		return !!this.db
			.select({ id: anvilRunProposals.id })
			.from(anvilRunProposals)
			.where(
				and(
					eq(anvilRunProposals.experimentId, experimentId),
					eq(anvilRunProposals.status, "pending"),
				),
			)
			.limit(1)
			.get();
	}

	private hasMessage({ terminalId }: TerminalAgentBinding) {
		return this.db
			.select({ recipient: anvilAgentMessages.recipient })
			.from(anvilAgentMessages)
			.all()
			.some(({ recipient }) => recipient.terminalId === terminalId);
	}
}
