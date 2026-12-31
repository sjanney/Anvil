import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { MINUTE_MS } from "@anvil/core";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { anvilExperiments, anvilTrainingRuns, type HostDb } from "../../db";

/** After a longer break, the user decides whether the chat goes on. */
const MAX_AWAY_MS = 30 * MINUTE_MS;
/** A second restart in this time may be the fault of the chat itself. */
const ONCE_MS = 30 * MINUTE_MS;

interface CutChat {
	sessionId: string;
	harnessSessionId: string;
	/** True if the agent was at work, and did not only have waiting messages. */
	interrupted: boolean;
	/** When it was last known to be live. */
	cutAt?: number;
}

const continuedSchema = z.record(z.string(), z.number());

export function continueText({ id, goal }: { id: string; goal: string }) {
	return [
		`[Anvil] Anvil restarted while you worked on the experiment ${JSON.stringify(goal)} (${id}).`,
		"Your last step may be incomplete. Read the experiment with experiment_get before you do anything else.",
		"A run that you were starting may already be there. Do not start it a second time.",
		"Then continue your task.",
	].join(" ");
}

function activeExperiment(db: HostDb, chat: CutChat) {
	return db
		.select({
			id: anvilExperiments.id,
			goal: anvilExperiments.goal,
			notify: anvilTrainingRuns.notify,
		})
		.from(anvilTrainingRuns)
		.innerJoin(
			anvilExperiments,
			eq(anvilExperiments.id, anvilTrainingRuns.experimentId),
		)
		.where(eq(anvilExperiments.status, "active"))
		.orderBy(desc(anvilTrainingRuns.createdAt))
		.all()
		.find(
			({ notify }) =>
				notify &&
				(notify.chatSessionId === chat.sessionId ||
					notify.agentSessionId === chat.harnessSessionId),
		);
}

/**
 * The message that continues a chat after a restart, if the chat works on an
 * active experiment. Null if the user must decide.
 */
export function createExperimentContinuer(options: {
	db: HostDb;
	/** Remembers what was continued, so that a crash cannot repeat forever. */
	statePath: string;
}) {
	return (chat: CutChat, now = Date.now()): string | null => {
		if (!chat.interrupted || now - (chat.cutAt ?? 0) > MAX_AWAY_MS) return null;
		const experiment = activeExperiment(options.db, chat);
		if (!experiment) return null;
		const continued = readContinued(options.statePath);
		const last = continued[experiment.id];
		if (last !== undefined && now - last < ONCE_MS) return null;
		// Written first: if the restart comes from this chat, the next one asks.
		const pending = `${options.statePath}.${process.pid}.tmp`;
		writeFileSync(
			pending,
			JSON.stringify({
				...Object.fromEntries(
					Object.entries(continued).filter(([, at]) => now - at < ONCE_MS),
				),
				[experiment.id]: now,
			}),
		);
		renameSync(pending, options.statePath);
		return continueText(experiment);
	};
}

function readContinued(path: string) {
	try {
		return continuedSchema.parse(JSON.parse(readFileSync(path, "utf8")));
	} catch {
		return {};
	}
}
