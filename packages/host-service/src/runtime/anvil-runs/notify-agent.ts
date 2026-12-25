import type { RunStopReason } from "@anvil/core";
import { asc, eq, inArray, lt } from "drizzle-orm";
import { anvilAgentMessages, type HostDb } from "../../db";
import { agentIsBusy } from "../../page-watch/trigger";
import { matchesAgentBinding } from "../../terminal-agents/matches-agent-binding";
import type { TerminalAgentStore } from "../../terminal-agents/store";
import type { TerminalAgentBinding } from "../../terminal-agents/types";

const POLL_MS = 5000;
const MAX_RETRY_MS = 10 * 60 * 1000;
/** A usage limit can last for hours, and each try adds a message to the chat. */
const TURN_RETRY_MS = 60 * 1000;
const MAX_TURN_RETRY_MS = 60 * 60 * 1000;
/** Some agents never report the start of a turn. */
const NO_REPORT_MS = 2 * 60 * 1000;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/** An agent reports "Attached" before its input is ready for text. */
const ATTACH_MS = 10_000;

export type Canceler = "user" | "agent";

export interface FinishedRun {
	id: string;
	name: string;
	status: "succeeded" | "failed" | "canceled" | "interrupted";
	stopReason: RunStopReason | null;
	/** Unknown when Anvil restarted before the run ended. */
	canceledBy?: Canceler;
	experiment?: { id: string; runsLeft: number; minutesLeft: number };
}

interface Reviewed<Status extends string> {
	id: string;
	name: string;
	status: Status;
}

/** `edited`: the user approved it with other settings. */
export type ReviewedProposal = Reviewed<"declined"> | Reviewed<"edited">;

export type AgentNotice = FinishedRun | ReviewedProposal;

const stopReasons: Record<RunStopReason, string> = {
	time_limit: "it reached its time limit",
	stalled: "it stopped making progress",
	diverged: "its loss diverged",
	disk_low: "the disk is almost full",
	budget: "the experiment has no time left",
};

const CONTINUE =
	"Read it with run_get and run_logs, then continue the task that started it.";

const TRY_AGAIN =
	"[Anvil] Your last turn ended in an error, for example at a usage limit. Continue the work that it interrupted. The message was:";

/** Holds no log text, so a training script cannot write prompts for the agent. */
export function noticeText(notice: AgentNotice) {
	const run = `${JSON.stringify(notice.name)} (${notice.id})`;
	if (notice.status === "declined")
		return `[Anvil] The user declined the proposed training run ${run}. Do not start it. Ask the user what to change.`;
	if (notice.status === "edited")
		return `[Anvil] The user changed the settings of the proposed training run ${run} and approved it. Read them with run_get before you use its result. Anvil sends another message when it ends.`;
	const { status, stopReason, experiment, canceledBy } = notice;
	const [result, next] =
		status === "canceled"
			? [
					canceledBy === "agent"
						? "was canceled by another agent"
						: canceledBy === "user"
							? "was canceled by the user"
							: "was canceled",
					"Do not start it again unless the user asks. Continue without its result, or ask the user what to do.",
				]
			: status === "interrupted"
				? [
						"was interrupted because Anvil closed",
						"If it saved a checkpoint, continue it with run_resume. Then continue the task that started it.",
					]
				: stopReason
					? [
							`was stopped by Anvil because ${stopReasons[stopReason]}`,
							CONTINUE,
						]
					: [status, CONTINUE];
	return [
		`[Anvil] Training run ${run} ${result}.`,
		next,
		experiment &&
			`Experiment ${experiment.id} has ${experiment.runsLeft} runs and ${experiment.minutesLeft} minutes left.`,
		"If you have already handled this result, do nothing.",
	]
		.filter(Boolean)
		.join(" ");
}

/** The same conversation, also after a restart gave it a new terminal or launch. */
export function findRecipient(
	store: Pick<TerminalAgentStore, "getChatOrTerminalAgent" | "listByWorkspace">,
	expected: TerminalAgentBinding,
): TerminalAgentBinding | undefined {
	const current = store.getChatOrTerminalAgent(expected.terminalId);
	if (matchesAgentBinding(current, expected)) return current;
	if (!expected.agentSessionId) return undefined;
	return store
		.listByWorkspace(expected.workspaceId)
		.find(
			(agent) =>
				agent.endedAt === undefined &&
				agent.agentId === expected.agentId &&
				agent.agentSessionId === expected.agentSessionId,
		);
}

function isReady({ lastEventType, lastEventAt }: TerminalAgentBinding) {
	if (lastEventType === "Attached")
		return Date.now() - lastEventAt >= ATTACH_MS;
	return !agentIsBusy(lastEventType);
}

/** Kept in the database with the recipient, so it also survives a restart. */
export interface Delivery {
	sentAt: number;
	/** How many turns with this message ended in an error. */
	failures: number;
	/** The last event of the turn that failed. */
	failedAt?: number;
}

export type DeliveryState = "working" | "done" | "failed" | "cut off";

/** What became of a message that Anvil sent to this agent. */
export function deliveryState(
	{ lastEventAt, lastEventType }: TerminalAgentBinding,
	{ sentAt, failedAt }: Delivery,
	now: number,
): DeliveryState {
	// Reading the workspace clears a failure without a new event.
	if (failedAt !== undefined && lastEventAt <= failedAt) return "failed";
	if (lastEventAt <= sentAt)
		return now - sentAt >= NO_REPORT_MS ? "done" : "working";
	if (agentIsBusy(lastEventType)) return "working";
	if (lastEventType === "Failed") return "failed";
	// The agent started again before it ended the turn.
	return lastEventType === "Attached" ? "cut off" : "done";
}

const recipientKey = ({ terminalId, agentSessionId }: TerminalAgentBinding) =>
	`${terminalId}:${agentSessionId ?? ""}`;

/**
 * Keeps messages until their agent is between turns, also across restarts. A
 * message stays until a turn with it ends well, so a usage limit does not lose it.
 */
export class AgentOutbox {
	private timer: NodeJS.Timeout | undefined;
	private delivering = false;
	private stopped = false;
	private readonly retries = new Map<string, { at: number; waitMs: number }>();

	constructor(
		private readonly db: HostDb,
		private readonly options: {
			getAgent: (
				recipient: TerminalAgentBinding,
			) => TerminalAgentBinding | undefined;
			send: (agent: TerminalAgentBinding, text: string) => Promise<void>;
			pollMs?: number;
			turnRetryMs?: number;
		},
	) {
		this.schedule();
	}

	add(recipient: TerminalAgentBinding, text: string) {
		this.db
			.insert(anvilAgentMessages)
			.values({ recipient, text, createdAt: Date.now() })
			.run();
		this.schedule(0);
	}

	/** Messages that arrive later wait for the next start. */
	stop() {
		this.stopped = true;
		clearTimeout(this.timer);
	}

	private get pollMs() {
		return this.options.pollMs ?? POLL_MS;
	}

	private schedule(delay = this.pollMs) {
		if (this.stopped || this.delivering) return;
		clearTimeout(this.timer);
		this.timer = setTimeout(() => void this.run(), delay);
		this.timer.unref();
	}

	private async run() {
		this.delivering = true;
		let isEmpty = false;
		try {
			isEmpty = await this.deliver();
		} catch (error) {
			if (!this.stopped)
				console.warn("[anvil-runs] could not deliver messages:", error);
		} finally {
			this.delivering = false;
		}
		if (!isEmpty) this.schedule();
	}

	private remove(messages: { id: number }[]) {
		this.db
			.delete(anvilAgentMessages)
			.where(
				inArray(
					anvilAgentMessages.id,
					messages.map(({ id }) => id),
				),
			)
			.run();
	}

	private saveDelivery(
		messages: ReturnType<typeof this.pending>,
		delivery: Delivery,
	) {
		for (const message of messages) {
			message.recipient = { ...message.recipient, delivery };
			this.db
				.update(anvilAgentMessages)
				.set({ recipient: message.recipient })
				.where(eq(anvilAgentMessages.id, message.id))
				.run();
		}
	}

	/** Returns the messages to send now. */
	private due(
		agent: TerminalAgentBinding,
		messages: ReturnType<typeof this.pending>,
	) {
		const sent = messages.filter(({ recipient }) => recipient.delivery);
		const delivery = sent.at(-1)?.recipient.delivery;
		if (!delivery) return messages;
		const now = Date.now();
		const state = deliveryState(agent, delivery, now);
		if (state === "working") return [];
		if (state === "done") {
			this.remove(sent);
			return messages.filter((message) => !sent.includes(message));
		}
		if (state === "cut off") return messages;
		let failure = delivery;
		if (failure.failedAt === undefined) {
			failure = {
				...delivery,
				failures: delivery.failures + 1,
				failedAt: agent.lastEventAt,
			};
			this.saveDelivery(sent, failure);
		}
		const waitMs = Math.min(
			(this.options.turnRetryMs ?? TURN_RETRY_MS) * 2 ** (failure.failures - 1),
			MAX_TURN_RETRY_MS,
		);
		return now - (failure.failedAt ?? now) >= waitMs ? messages : [];
	}

	private pending() {
		return this.db
			.select()
			.from(anvilAgentMessages)
			.orderBy(asc(anvilAgentMessages.id))
			.all();
	}

	private async deliver() {
		this.db
			.delete(anvilAgentMessages)
			.where(lt(anvilAgentMessages.createdAt, Date.now() - MAX_AGE_MS))
			.run();
		const groups = new Map<string, ReturnType<typeof this.pending>>();
		for (const message of this.pending()) {
			const key = recipientKey(message.recipient);
			groups.set(key, [...(groups.get(key) ?? []), message]);
		}
		for (const [key, messages] of groups) {
			const recipient = messages[0]?.recipient;
			const agent = recipient && this.options.getAgent(recipient);
			const retry = this.retries.get(key);
			if (!agent || !isReady(agent) || (retry && retry.at > Date.now()))
				continue;
			const due = this.due(agent, messages);
			if (due.length === 0) continue;
			const failures = Math.max(
				0,
				...due.map(({ recipient }) => recipient.delivery?.failures ?? 0),
			);
			// The turn can start, and even end, before `send` returns.
			const sentAt = Date.now();
			try {
				await this.options.send(
					agent,
					[
						...(failures > 0 ? [TRY_AGAIN] : []),
						...due.map(({ text }) => text),
					].join("\n\n"),
				);
			} catch (error) {
				const waitMs = Math.min(
					(retry?.waitMs ?? this.pollMs) * 2,
					MAX_RETRY_MS,
				);
				this.retries.set(key, { at: Date.now() + waitMs, waitMs });
				console.warn("[anvil-runs] could not wake the agent:", error);
				continue;
			}
			this.retries.delete(key);
			this.saveDelivery(due, { sentAt, failures });
			if (this.stopped) break;
		}
		return this.pending().length === 0;
	}
}
