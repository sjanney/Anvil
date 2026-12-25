import type { AvailableCommand, Decision, Item } from "@superset/chat/protocol";
import { isKnownItem } from "@superset/chat/protocol";
import { memo } from "react";
import { AnvilRunCard } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunCard";
// ANVIL: training run cards in the transcript
import { AnvilRunProposalCard } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunProposalCard";
import { LoraRankCard } from "renderer/routes/_authenticated/_dashboard/components/LoraRankCard";
import { useChatPaneActions } from "../../../../../../providers/ChatPaneActionsProvider";
import type { ChatForkTarget } from "../../../../../../types";
import { useAnvilRunCards } from "../../../../providers/AnvilRunCardsProvider";
import {
	anvilProposalCall,
	anvilRunCall,
	launchesAnvilRun,
} from "../../../../utils/anvilRunCall";
import { loraRankCall } from "../../../../utils/loraRankCall";
import { pluginConnectCall } from "../../../../utils/pluginConnectCall";
import { rowKindForItem } from "../../../../utils/rowKind";
import { isNestedTool, subagentLines } from "../../../../utils/subagentLines";
import { AgentMessageRow } from "../../../AgentMessageRow";
import { AnvilRunCompareLink } from "../../../AnvilRunCompareLink";
import { ApprovalRow } from "../../../ApprovalRow";
import { NestedToolCallRow } from "../../../NestedToolCallRow";
import { NoticeRow } from "../../../NoticeRow";
import { PlanRow } from "../../../PlanRow";
import { PluginConnectCard } from "../../../PluginConnectCard";
import { ReasoningRow } from "../../../ReasoningRow";
import { ToolCallRow } from "../../../ToolCallRow";
import { UnknownItemRow } from "../../../UnknownItemRow";
import { UserMessageRow } from "../../../UserMessageRow";
import { RailStep } from "../RailStep";

export type ItemRowProps = {
	item: Item;
	childItems?: readonly Item[] | undefined;
	approvalTarget?: Item | undefined;
	asker?: string | undefined;
	afterTarget?: boolean;
	text: string;
	harness: string | undefined;
	commands?: ReadonlyMap<string, AvailableCommand> | undefined;
	pending?: boolean | undefined;
	onRespond: (approvalId: string, decision: Decision) => void;
	onFork?: ((target: ChatForkTarget) => void) | undefined;
	canForkToWorktree?: boolean;
	lastReply?: boolean;
	pagesShownEarlier?: string | undefined;
};

export const ItemRow = memo(function ItemRow({
	afterTarget = false,
	approvalTarget,
	asker,
	canForkToWorktree,
	childItems,
	commands,
	lastReply = false,
	harness,
	item,
	onFork,
	onRespond,
	pagesShownEarlier,
	pending,
	text,
}: ItemRowProps) {
	const runCards = useAnvilRunCards();
	const { askAgent, fillComposer } = useChatPaneActions();
	if (rowKindForItem(item) === "unknown" || !isKnownItem(item)) {
		return <UnknownItemRow item={item} />;
	}
	switch (item.kind) {
		case "user_message":
			return (
				<UserMessageRow
					commands={commands}
					harness={harness}
					item={item}
					pending={pending}
				/>
			);
		case "agent_message":
			return (
				<AgentMessageRow
					canForkToWorktree={canForkToWorktree}
					lastReply={lastReply}
					item={item}
					onFork={onFork}
					pagesShownEarlier={pagesShownEarlier}
					text={text}
				/>
			);
		case "reasoning":
			return <ReasoningRow item={item} text={text} />;
		case "tool_call": {
			const connectCall = pluginConnectCall(item);
			if (connectCall) {
				return (
					<RailStep>
						<PluginConnectCard
							call={connectCall}
							fallback={<ToolCallRow item={item} />}
						/>
					</RailStep>
				);
			}
			// ANVIL: a training run command shows its run under the call
			const proposalId = anvilProposalCall(item);
			if (proposalId) {
				return (
					<RailStep>
						<AnvilRunProposalCard proposalId={proposalId} />
					</RailStep>
				);
			}
			const loraRank = loraRankCall(item);
			if (loraRank) {
				return (
					<RailStep>
						<LoraRankCard
							{...loraRank}
							fallback={<ToolCallRow item={item} />}
							onPrompt={fillComposer}
						/>
					</RailStep>
				);
			}
			const anvilRun = anvilRunCall(item);
			const comparedRuns = runCards.comparisons.get(item.id);
			if (anvilRun && runCards.owners.get(anvilRun.runId) === item.id) {
				return (
					<RailStep>
						<div className="flex min-w-0 flex-col gap-1.5">
							<AnvilRunCard
								runId={anvilRun.runId}
								compact={!launchesAnvilRun(item)}
								command={<ToolCallRow item={item} />}
								onAskAgent={askAgent}
							/>
							{comparedRuns && <AnvilRunCompareLink runIds={comparedRuns} />}
						</div>
					</RailStep>
				);
			}
			if (subagentLines(item, childItems)) {
				return <NestedToolCallRow item={item} />;
			}
			return (
				<RailStep>
					{isNestedTool(item, childItems) ? (
						<NestedToolCallRow item={item} />
					) : (
						<ToolCallRow item={item} />
					)}
				</RailStep>
			);
		}
		case "plan":
			return <PlanRow item={item} />;
		case "approval_request":
			return (
				<ApprovalRow
					afterTarget={afterTarget}
					asker={asker}
					item={item}
					onRespond={onRespond}
					target={approvalTarget}
				/>
			);
		case "notice":
			return <NoticeRow item={item} />;
	}
});
