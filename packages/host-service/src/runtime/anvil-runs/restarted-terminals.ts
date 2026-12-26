import { and, gte, inArray, isNotNull } from "drizzle-orm";
import { type HostDb, terminalAgentBindings } from "../../db";
import { agentIsBusy } from "../../page-watch/trigger";
import {
	findResumeCandidateBinding,
	findResumedSuccessorTerminalId,
	getTerminalAgentBinding,
} from "../../terminal-agents/persistence";
import type { TerminalAgentBinding } from "../../terminal-agents/types";

/** The window opens the terminals that are on screen first, right after a start. */
const START_MS = 60_000;
const CHECK_MS = 30_000;
/** Anvil needs some minutes to be sure that a terminal is gone. */
const WATCH_MS = 15 * 60_000;

/**
 * Starts the agent of a lost terminal again when it has a message. It tries each
 * terminal once, and leaves an agent that somebody closed.
 */
export function createTerminalAgentReopener(options: {
	db: HostDb;
	resume: (terminal: {
		workspaceId: string;
		terminalId: string;
	}) => Promise<unknown>;
	startMs?: number;
}) {
	const opensAt = Date.now() + (options.startMs ?? START_MS);
	const tried = new Set<string>();
	return ({
		chatSessionId,
		workspaceId,
		terminalId: first,
		agentSessionId,
	}: TerminalAgentBinding) => {
		if (chatSessionId || !agentSessionId || Date.now() < opensAt) return;
		const terminalId =
			findResumedSuccessorTerminalId(options.db, workspaceId, first) ?? first;
		if (tried.has(terminalId)) return;
		const lost = findResumeCandidateBinding(
			options.db,
			workspaceId,
			terminalId,
		);
		// The terminal can have another conversation by now.
		if (lost?.agentSessionId !== agentSessionId) return;
		tried.add(terminalId);
		options.resume({ workspaceId, terminalId }).catch((error) => {
			console.warn("[anvil-runs] could not start an agent again:", error);
		});
	};
}

/** Agents that were at work when their terminal was lost, since a given time. */
function cutAgents(db: HostDb, since: number) {
	return db
		.select({ terminalId: terminalAgentBindings.terminalId })
		.from(terminalAgentBindings)
		.where(
			and(
				gte(terminalAgentBindings.endedAt, since),
				// "resumed": a window was faster, and the agent now waits for text.
				inArray(terminalAgentBindings.endReason, [
					"terminal-exited",
					"resumed",
				]),
				isNotNull(terminalAgentBindings.agentSessionId),
			),
		)
		.all()
		.flatMap(({ terminalId }) => {
			const agent = getTerminalAgentBinding(db, terminalId);
			return agent && agentIsBusy(agent.lastEventType) ? [agent] : [];
		});
}

/**
 * After a restart, sends a message to each terminal agent that worked on an
 * experiment. The outbox starts the agent again if it needs to.
 */
export class CutTerminalAgents {
	private readonly startedAt: number;
	private readonly timer: NodeJS.Timeout;
	private readonly seen = new Set<string>();

	constructor(
		private readonly options: {
			db: HostDb;
			/** The same conversation, if it is live again. */
			findLive: (
				agent: TerminalAgentBinding,
			) => TerminalAgentBinding | undefined;
			/** Null if the user must decide. */
			textFor: (
				cut: {
					sessionId: string;
					harnessSessionId: string;
					interrupted: boolean;
					cutAt: number;
				},
				restartedAt: number,
			) => string | null;
			send: (agent: TerminalAgentBinding, text: string) => void;
		},
	) {
		this.startedAt = Date.now();
		this.timer = setInterval(() => {
			if (Date.now() - this.startedAt > WATCH_MS) this.stop();
			try {
				this.check();
			} catch (error) {
				console.warn("[anvil-runs] could not continue an agent:", error);
			}
		}, CHECK_MS);
		this.timer.unref();
	}

	check() {
		for (const agent of cutAgents(this.options.db, this.startedAt)) {
			if (this.seen.has(agent.terminalId)) continue;
			this.seen.add(agent.terminalId);
			const live = this.options.findLive(agent);
			// The user already gave it something to do.
			if (live && live.lastEventType !== "Attached") continue;
			const text = this.options.textFor(
				{
					sessionId: agent.terminalId,
					harnessSessionId: agent.agentSessionId ?? "",
					interrupted: true,
					// Agents report each step, so this is close to the end.
					cutAt: agent.lastEventAt,
				},
				this.startedAt,
			);
			if (text) this.options.send(agent, text);
		}
	}

	stop() {
		clearInterval(this.timer);
	}
}
