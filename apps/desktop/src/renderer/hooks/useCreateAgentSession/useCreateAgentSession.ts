import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useAgentChoices } from "renderer/hooks/useAgentChoices";
import {
	agentLaunchPreset,
	useResolveOpenAsChat,
} from "renderer/hooks/useResolveOpenAsChat";
import { DEMO_WORKSPACE_ID } from "renderer/lib/anvil-demo/fixtures";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { AGENT_STORAGE_KEY } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/components/DashboardNewWorkspaceForm/PromptGroup/types";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { useWorkspaceCreates } from "renderer/stores/workspace-creates";

export function useCreateAgentSession() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { machineId, activeHostUrl } = useLocalHostService();
	const { agents } = useAgentChoices(activeHostUrl);
	const { submit } = useWorkspaceCreates();
	const resolveOpenAsChat = useResolveOpenAsChat();
	const busy = useRef(false);
	const [isPending, setIsPending] = useState(false);

	const createSession = async (
		prompt: string,
		options: {
			/** A preset such as "claude", used when this device has an agent for it; otherwise the remembered agent. */
			preset?: string;
			/** Open in the chat surface when the agent and this device support it. */
			preferChat?: boolean;
			name?: string;
			/** ANVIL: opens the agent in this project. Without it, in a session of its own. */
			projectId?: string;
			/** Shows the new workspace in place. Without it, the app navigates there. */
			onStarted?: (workspaceId: string) => void;
		} = {},
	): Promise<boolean> => {
		if (busy.current) return false;
		const demo = useAnvilDemoStore.getState().demo;
		if (demo) {
			await demo.chat.prompt({
				clientId: crypto.randomUUID(),
				content: [{ type: "text", text: prompt }],
			});
			if (options.onStarted) options.onStarted(DEMO_WORKSPACE_ID);
			else
				await navigate({
					to: "/workspace/$workspaceId",
					params: { workspaceId: DEMO_WORKSPACE_ID },
				});
			return true;
		}
		if (!machineId) {
			toast.error(t({ message: "Host service is not running" }));
			return false;
		}
		const terminalAgents = agents.filter((agent) => agent.id !== "superset");
		const stored = window.localStorage.getItem(AGENT_STORAGE_KEY);
		const choice =
			terminalAgents.find(
				(option) =>
					options.preset !== undefined &&
					agentLaunchPreset(option) === options.preset,
			) ??
			terminalAgents.find((option) => option.id === stored) ??
			terminalAgents[0];
		const agent = choice?.id;
		if (!choice || !agent) {
			toast.error(
				t({ message: "No terminal agent is configured on this device" }),
			);
			return false;
		}
		busy.current = true;
		setIsPending(true);
		try {
			const openAsChat =
				options.preferChat === true &&
				(await resolveOpenAsChat(agentLaunchPreset(choice)));
			const { workspaceId, completed } = submit({
				hostId: machineId,
				snapshot: {
					id: crypto.randomUUID(),
					projectId: options.projectId ?? null,
					...(options.name ? { name: options.name } : {}),
					agents: [
						{ agent, prompt, ...(openAsChat ? { surface: "chat" } : {}) },
					],
				},
			});
			if (options.onStarted) options.onStarted(workspaceId);
			else
				void navigate({
					to: "/workspace/$workspaceId",
					params: { workspaceId },
				}).catch((error) => toast.error(errorMessage(error)));
			const result = await completed;
			return result.ok;
		} catch (error) {
			toast.error(errorMessage(error));
			return false;
		} finally {
			busy.current = false;
			setIsPending(false);
		}
	};
	return { createSession, isPending };
}
