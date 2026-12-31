import { MINUTE_MS } from "@anvil/core";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { experimentBudget } from "./experiments";
import type { AgentNotice, Canceler, FinishedRun } from "./notify-agent";
import type { RunContext } from "./run-context";

export type EndedStatus = FinishedRun["status"];

/** Tells the agent that started a run how it ended. */
export class RunNotices {
	constructor(
		private readonly context: RunContext,
		readonly send: (agent: TerminalAgentBinding, notice: AgentNotice) => void,
	) {}

	/** A message that cannot be saved must not stop the queue. */
	ended(id: string, status: EndedStatus, canceledBy?: Canceler) {
		try {
			this.sendEnded(id, status, canceledBy);
		} catch (error) {
			console.warn("[anvil-runs] could not save the agent's message:", error);
		}
	}

	private sendEnded(id: string, status: EndedStatus, canceledBy?: Canceler) {
		const run = this.context.store.stored(id);
		if (!run?.notify) return;
		const { experimentId } = run;
		const budget =
			experimentId && experimentBudget(this.context.db, experimentId);
		this.send(run.notify, {
			id,
			name: run.spec.name,
			status,
			canceledBy,
			stopReason: run.stopReason,
			...(budget && {
				experiment: {
					id: experimentId,
					runsLeft: budget.runsLeft,
					minutesLeft: Math.floor(budget.msLeft / MINUTE_MS),
				},
			}),
		});
	}
}
