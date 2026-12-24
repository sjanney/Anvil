import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { cn } from "@superset/ui/utils";
import { useRef } from "react";
import { AgentIcon } from "renderer/components/AgentIcon";
import {
	CodingAgentSetup,
	type CodingAgentSetupStep,
} from "renderer/routes/_authenticated/components/CodingAgentSetup";
import {
	CODING_AGENT_NAMES,
	type CodingAgentId,
} from "renderer/routes/_authenticated/components/CodingAgentSetup/constants";

/** Says why the agent cannot start, at the top edge of the composer. */
export function AgentSignInNotice({
	agent,
	missing,
	step,
	onStepChange,
	onSkip,
}: {
	agent: CodingAgentId | null;
	missing: CodingAgentSetupStep | null;
	/** The open dialog. */
	step: CodingAgentSetupStep | null;
	onStepChange: (step: CodingAgentSetupStep | null) => void;
	/** The agent has a key that Anvil cannot see. */
	onSkip: () => void;
}) {
	const need = agent && missing ? { agent, missing } : null;
	// The words stay while the strip closes.
	const last = useRef(need);
	if (need) last.current = need;
	const shown = last.current;
	const name = shown ? CODING_AGENT_NAMES[shown.agent] : "";
	return (
		<>
			<div
				inert={!need}
				className={cn(
					"grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity",
					need ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
				)}
			>
				<div className="min-h-0 overflow-hidden">
					{shown && (
						<div className="-mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-t-2xl border border-border border-b-0 bg-foreground/[0.025] pt-1.5 pr-1.5 pb-5.5 pl-3.5 text-muted-foreground text-xs">
							<AgentIcon presetId={shown.agent} className="size-3.5" />
							<output className="min-w-0 flex-1">
								{shown.missing === "install" ? (
									<Trans>{name} is not installed on this device.</Trans>
								) : (
									<Trans>
										{name} needs you to sign in before it can start.
									</Trans>
								)}
							</output>
							{shown.missing === "sign-in" && (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="h-6 rounded-md px-2 text-xs"
									onClick={onSkip}
								>
									<Trans>I use an API key</Trans>
								</Button>
							)}
							<Button
								type="button"
								size="sm"
								className="h-6 rounded-md px-2.5 text-xs"
								onClick={() => onStepChange(shown.missing)}
							>
								{shown.missing === "install" ? (
									<Trans>Install</Trans>
								) : (
									<Trans>Sign in</Trans>
								)}
							</Button>
						</div>
					)}
				</div>
			</div>
			{agent && step && (
				<Dialog
					open
					onOpenChange={(open) => {
						if (!open) onStepChange(null);
					}}
				>
					<DialogContent>
						<DialogHeader>
							<DialogTitle>{CODING_AGENT_NAMES[agent]}</DialogTitle>
						</DialogHeader>
						<CodingAgentSetup
							agent={agent}
							step={step}
							onInstalled={() => onStepChange("sign-in")}
							onSignedIn={() => onStepChange(null)}
							onCancel={() => onStepChange(null)}
						/>
					</DialogContent>
				</Dialog>
			)}
		</>
	);
}
