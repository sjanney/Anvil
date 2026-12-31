import type { RunPlace, RunSpec } from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { remotePlace } from "../../../runtime/anvil-places/places";
import type { AnvilRuns } from "../../../runtime/anvil-runs/anvil-runs";
import type { TerminalAgentStore } from "../../../terminal-agents/store";

export const runId = z.object({ id: z.uuid() });
/** Terminal of the agent that asks, so Anvil does not report its own action to it. */
export const byAgent = { terminalId: z.string().min(1).max(200).optional() };
export const note = z.string().trim().max(4000);
export const runLinks = z.object({
	/** An agent's run joins the active experiment of its workspace, unless this is "none". */
	experimentId: z.uuid().or(z.literal("none")).optional(),
	hypothesis: note.optional(),
	/** Terminal of the agent that Anvil wakes when the run ends. */
	terminalId: z.string().min(1).max(200).optional(),
});

export function links(
	{ terminalId, experimentId, ...rest }: z.output<typeof runLinks>,
	store: TerminalAgentStore,
) {
	const agent = terminalId
		? store.getChatOrTerminalAgent(terminalId)
		: undefined;
	return {
		...rest,
		experimentId: experimentId === "none" ? undefined : experimentId,
		notify: agent?.endedAt === undefined ? agent : undefined,
	};
}

/** Links of a new run, which counts in the experiment that its agent works on. */
export function newLinks(
	runs: AnvilRuns,
	input: z.output<typeof runLinks> & { workspaceId?: string },
	store: TerminalAgentStore,
) {
	const { terminalId, experimentId, hypothesis, workspaceId } = input;
	return links(
		{
			terminalId,
			hypothesis,
			experimentId:
				experimentId ??
				(terminalId && workspaceId
					? runs.experiments.activeIn(workspaceId)
					: undefined),
		},
		store,
	);
}

/** Tells an agent if it can end its turn and wait for a message. */
export function withNotice<T extends object>(
	run: T,
	{ terminalId }: { terminalId?: string },
	{ notify }: { notify?: unknown },
) {
	return {
		...run,
		willNotify: Boolean(notify),
		notifyReason: notify
			? "Anvil sends you a message when this run ends. End your turn, and do not poll."
			: `${
					terminalId
						? "Anvil does not know an open agent session with this terminal."
						: "This command did not come from an agent session in Anvil."
				} No message will come. Wait with: anvil run wait <run id>`,
	};
}

/** A run with missing data fails after it waited in the queue, and uses up budget. */
export function assertData(
	runs: AnvilRuns,
	target: { projectId: string; workspaceId?: string; place?: RunPlace },
	spec: RunSpec,
) {
	const remote = remotePlace(target.place);
	for (const path of spec.data ?? []) {
		const found = runs.folders.findData(target, path);
		if (remote) {
			const problem = runs.places.dataProblem(remote, target, path);
			if (!problem) continue;
			throw new TRPCError({
				code: "PRECONDITION_FAILED",
				message: found
					? `${path} is outside the folder that Anvil copies to the machine. Copy ${found} into that folder, and use a path relative to it.`
					: `The data does not exist: ${path}. Give a path relative to the project.`,
			});
		}
		if (found === path) continue;
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: found
				? `${path} is not in this workspace, because Git ignores it. It is in the main project folder. Use the full path in the arguments and in data: ${found}`
				: `The data does not exist: ${path}. Give a path relative to the project, or a full path.`,
		});
	}
}

export function assertTarget(
	runs: AnvilRuns,
	{ projectId, workspaceId }: { projectId: string; workspaceId?: string },
) {
	if (
		!runs.folders.project(projectId) ||
		(workspaceId && !runs.folders.workspace(projectId, workspaceId))
	)
		throw new TRPCError({
			code: "NOT_FOUND",
			message: "The project or workspace is unavailable on this host.",
		});
}

/** A request with a terminal comes from the agent in it. */
export function startedBy(
	{ terminalId }: { terminalId?: string },
	freeOnly = false,
) {
	return terminalId || freeOnly ? ("agent" as const) : ("user" as const);
}

/** The ID of the new run. A repeated request with the same ID starts nothing. */
export const newRunId = z.uuid().optional();

/** Agent tools and CLI commands set it, so they can never spend money. */
export const freeOnly = z.boolean().optional();
