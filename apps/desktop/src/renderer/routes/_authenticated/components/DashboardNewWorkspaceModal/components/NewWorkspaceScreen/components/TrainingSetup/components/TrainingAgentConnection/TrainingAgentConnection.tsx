import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { Skeleton } from "@superset/ui/skeleton";
import { useState } from "react";
import { LuCheck } from "react-icons/lu";
import { electronTrpc } from "renderer/lib/electron-trpc";
import {
	CodingAgentSetup,
	type CodingAgentSetupStep,
} from "renderer/routes/_authenticated/components/CodingAgentSetup";
import { CODING_AGENT_NAMES } from "renderer/routes/_authenticated/components/CodingAgentSetup/constants";
import { useAgentSignInState } from "renderer/routes/_authenticated/components/CodingAgentSetup/hooks/useAgentSignInState";

export function TrainingAgentConnection({
	agent,
	selected = false,
	onSelect,
}: {
	agent: "claude" | "codex";
	selected?: boolean;
	onSelect: (agent: "claude" | "codex") => void;
}) {
	const [step, setStep] = useState<CodingAgentSetupStep | null>(null);
	const binary = electronTrpc.codingAgents.status.useQuery({ agent });
	const installed = binary.data?.installed === true;
	const signIn = useAgentSignInState(agent, installed);
	const name = CODING_AGENT_NAMES[agent];
	const connected = signIn.signedIn === true;
	return (
		<div className="flex min-w-0 items-center justify-between gap-2 border-border border-b py-2.5">
			<div className="min-w-0 text-sm">
				<p className="font-medium">{name}</p>
				{connected && (
					<p className="truncate text-muted-foreground text-xs">
						{signIn.account ?? <Trans>Signed in</Trans>}
					</p>
				)}
			</div>
			{binary.isPending || signIn.isLoading ? (
				<Skeleton className="h-7 w-16" />
			) : selected && connected ? (
				<span className="inline-flex items-center gap-1.5 text-muted-foreground text-xs">
					<LuCheck
						aria-hidden
						className="size-3.5 text-[var(--anvil-ink-blue)]"
					/>
					<Trans>Connected</Trans>
				</span>
			) : (
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="rounded-full"
					onClick={() => {
						if (connected) onSelect(agent);
						else setStep(installed ? "sign-in" : "install");
					}}
				>
					{connected ? (
						<Trans>Select</Trans>
					) : installed ? (
						<Trans>Sign in</Trans>
					) : (
						<Trans>Install</Trans>
					)}
				</Button>
			)}
			{step && (
				<Dialog
					open
					onOpenChange={(open) => {
						if (!open) setStep(null);
					}}
				>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>{name}</DialogTitle>
						</DialogHeader>
						<CodingAgentSetup
							agent={agent}
							step={step}
							onInstalled={() => setStep("sign-in")}
							onSignedIn={() => {
								setStep(null);
								onSelect(agent);
							}}
							onCancel={() => setStep(null)}
						/>
					</DialogContent>
				</Dialog>
			)}
		</div>
	);
}
