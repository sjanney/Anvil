import { useLingui } from "@lingui/react/macro";
import type { UserContent } from "@superset/chat/protocol";
import { useState } from "react";
import { useCreateAgentSession } from "renderer/hooks/useCreateAgentSession";
import { DEMO_WORKSPACE_ID } from "renderer/lib/anvil-demo/fixtures";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { TRAINING_AGENT_PROMPT } from "../../../../constants";
import { useStartTrainingChat } from "../../../../hooks/useStartTrainingChat";
import type { RunAgent } from "../../../../providers/RunAgentProvider";
import { useWorkbenchStore } from "../../../../stores/workbenchStore";
import type { RunRecord, TrainingRunRow } from "../../../../types";
import {
	aboutExperimentPrompt,
	aboutRunsPrompt,
	compareRunsPrompt,
	fixRunPrompt,
	nextRunPrompt,
	reviewRunPrompt,
	runExperimentPrompt,
} from "../../../../utils/runPrompts";

const NO_PROMPTS: UserContent[][] = [];

/** Finds or starts the chat that belongs to the page on screen. */
export function useWorkbenchAgent({
	pageKey,
	workspaceId,
	run,
	experiment,
	comparedRuns,
	hasRoom,
}: {
	pageKey: string;
	/** The workspace that launched the run or experiment. */
	workspaceId: string | null;
	run: RunRecord | null;
	experiment: { id: string; goal: string; projectId: string } | null;
	comparedRuns: TrainingRunRow[];
	hasRoom: boolean;
}) {
	const { t } = useLingui();
	const { isDemo } = useAnvilHost();
	const { workspaces } = useHostWorkspaces();
	const { createSession, isPending } = useCreateAgentSession();
	const startTrainingChat = useStartTrainingChat();
	const isOpen = useWorkbenchStore((state) => state.isAgentOpen);
	const setOpen = useWorkbenchStore((state) => state.setAgentOpen);
	const linkedId = useWorkbenchStore((state) => state.chats[pageKey]);
	const linkChat = useWorkbenchStore((state) => state.linkChat);
	const [startingPage, setStartingPage] = useState<string | null>(null);
	const [queued, setQueued] = useState<{
		pageKey: string;
		prompts: UserContent[][];
	} | null>(null);

	const canReach = (chat: string) =>
		isDemo || workspaces.some(({ id }) => id === chat);
	// A linked chat that was deleted gives way to the chat that launched the run.
	const chatId =
		linkedId && (canReach(linkedId) || startingPage === pageKey)
			? linkedId
			: isDemo
				? DEMO_WORKSPACE_ID
				: workspaceId;
	const openChatId = chatId && canReach(chatId) ? chatId : null;
	// The new chat is here. If someone deletes it, the page must not wait for it.
	if (startingPage === pageKey && !isPending && linkedId && canReach(linkedId))
		setStartingPage(null);

	const subjects = run ? [run] : comparedRuns;
	const [projectId, ...otherProjects] = new Set(
		experiment ? [experiment.projectId] : subjects.map((run) => run.projectId),
	);
	const session = {
		preferChat: true,
		// Runs of several projects have no one project to open.
		projectId: otherProjects.length === 0 ? projectId : undefined,
	};

	const ask = async (prompt: string) => {
		if (!hasRoom) {
			await createSession(prompt, session);
			return;
		}
		setOpen(true);
		if (openChatId && !isDemo) {
			setQueued({ pageKey, prompts: [[{ type: "text", text: prompt }]] });
			return;
		}
		// One chat starts at a time.
		if (isPending) return;
		setStartingPage(pageKey);
		const isStarted = await createSession(prompt, {
			...session,
			onStarted: (id) => linkChat(pageKey, id),
		});
		if (!isStarted) setStartingPage(null);
	};

	const suggestions = run
		? run.status === "failed"
			? [
					{
						label: t`Find the cause, fix it and rerun`,
						onSelect: () => void ask(fixRunPrompt(run)),
					},
				]
			: run.status === "succeeded"
				? [
						{
							label: t`What should I try next?`,
							onSelect: () => void ask(nextRunPrompt(run)),
						},
					]
				: [
						{
							label: t`How is it going?`,
							onSelect: () => void ask(reviewRunPrompt(run)),
						},
					]
		: experiment
			? [
					{
						label: t`Continue this experiment`,
						onSelect: () => void ask(runExperimentPrompt(experiment)),
					},
				]
			: comparedRuns.length > 1
				? [
						{
							label: t`Which one should I keep?`,
							onSelect: () => void ask(compareRunsPrompt(comparedRuns)),
						},
					]
				: [];

	const isStartingHere =
		startingPage === pageKey && (isPending || linkedId !== undefined);
	const context: RunAgent = {
		ask: (prompt) => void ask(prompt),
		isStarting: isPending,
		pane: hasRoom ? { isOpen, setOpen } : null,
	};
	return {
		context,
		startTraining: () => startTrainingChat(TRAINING_AGENT_PROMPT),
		pane: {
			workspaceId: openChatId,
			isStarting: isStartingHere,
			isBusy: isPending && !openChatId,
			suggestions,
			pendingPrompts: queued?.pageKey === pageKey ? queued.prompts : NO_PROMPTS,
			onPendingPromptsSent: () => setQueued(null),
			onAsk: (question: string) =>
				void ask(
					experiment
						? aboutExperimentPrompt(experiment, question)
						: aboutRunsPrompt(subjects, question),
				),
			onClose: () => setOpen(false),
		},
	};
}
