import type { RunStopReason } from "@anvil/core";
import { agentIsBusy } from "../../page-watch/trigger";
import { matchesAgentBinding } from "../../terminal-agents/matches-agent-binding";
import type { TerminalAgentBinding } from "../../terminal-agents/types";

const POLL_MS = 5000;
const MAX_WAIT_MS = 6 * 60 * 60 * 1000;

export interface FinishedRun {
	id: string;
	name: string;
	status: "succeeded" | "failed";
	stopReason: RunStopReason | null;
	experiment?: { id: string; runsLeft: number; minutesLeft: number };
}

const stopReasons: Record<RunStopReason, string> = {
	time_limit: "it reached its time limit",
	stalled: "it stopped making progress",
	diverged: "its loss diverged",
	disk_low: "the disk is almost full",
	budget: "the experiment has no time left",
};

/** Holds no log text, so a training script cannot write prompts for the agent. */
export function runMessage({
	id,
	name,
	status,
	stopReason,
	experiment,
}: FinishedRun) {
	const result = stopReason
		? `was stopped by Anvil because ${stopReasons[stopReason]}`
		: status;
	return [
		`[Anvil] Training run ${JSON.stringify(name)} (${id}) ${result}.`,
		"Read it with run_get and run_logs, then continue the task that started it.",
		experiment &&
			`Experiment ${experiment.id} has ${experiment.runsLeft} runs and ${experiment.minutesLeft} minutes left.`,
		"If you have already handled this result, do nothing.",
	]
		.filter(Boolean)
		.join(" ");
}

/** Sends only to the agent that launched the run, and only between its turns. */
export async function deliverToAgent({
	expected,
	getAgent,
	send,
	pollMs = POLL_MS,
	maxWaitMs = MAX_WAIT_MS,
}: {
	expected: TerminalAgentBinding;
	getAgent: () => TerminalAgentBinding | undefined;
	send: () => Promise<void>;
	pollMs?: number;
	maxWaitMs?: number;
}): Promise<boolean> {
	const deadline = Date.now() + maxWaitMs;
	while (Date.now() < deadline) {
		const agent = getAgent();
		if (!agent || !matchesAgentBinding(agent, expected)) return false;
		if (!agentIsBusy(agent.lastEventType)) {
			await send();
			return true;
		}
		await new Promise((resolve) => setTimeout(resolve, pollMs).unref());
	}
	return false;
}
