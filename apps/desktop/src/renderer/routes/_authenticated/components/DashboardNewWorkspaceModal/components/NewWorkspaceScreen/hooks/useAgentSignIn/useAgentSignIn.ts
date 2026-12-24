import { useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import type { CodingAgentSetupStep } from "renderer/routes/_authenticated/components/CodingAgentSetup";
import { isCodingAgentId } from "renderer/routes/_authenticated/components/CodingAgentSetup/constants";
import { useAgentSignInState } from "renderer/routes/_authenticated/components/CodingAgentSetup/hooks/useAgentSignInState";
import { useWorkspaceCreateDefaultsStore } from "renderer/stores/workspace-create-defaults";
import { missingAgentStep } from "./missingAgentStep";

/** What the picked agent still needs on this device, and the dialog that gives it. */
export function useAgentSignIn({
	presetId,
	isThisDevice,
}: {
	presetId: string | null;
	isThisDevice: boolean;
}) {
	const agent = isThisDevice && isCodingAgentId(presetId) ? presetId : null;
	const usesApiKey = useWorkspaceCreateDefaultsStore(
		({ apiKeyAgents }) => agent !== null && apiKeyAgents.includes(agent),
	);
	const setUsesApiKey = useWorkspaceCreateDefaultsStore(
		({ setAgentUsesApiKey }) => setAgentUsesApiKey,
	);
	const [step, setStep] = useState<CodingAgentSetupStep | null>(null);
	const isWatched = agent !== null;
	const binary = electronTrpc.codingAgents.status.useQuery(
		{ agent: agent ?? "claude" },
		{ enabled: isWatched },
	);
	const installed = isWatched ? binary.data?.installed : undefined;
	const { signedIn } = useAgentSignInState(
		agent ?? "claude",
		installed === true,
	);
	const missing = missingAgentStep({
		installed,
		signedIn: usesApiKey ? true : signedIn,
	});
	return {
		agent,
		missing,
		step,
		setStep,
		skip: () => agent && setUsesApiKey(agent),
	};
}
