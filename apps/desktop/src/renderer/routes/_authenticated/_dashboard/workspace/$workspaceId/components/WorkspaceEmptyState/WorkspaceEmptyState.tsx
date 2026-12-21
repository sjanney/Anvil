import { Trans, useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import type { IconType } from "react-icons";
import { BsTerminalPlus } from "react-icons/bs";
import { LuGitCompareArrows, LuMessageSquare, LuSearch } from "react-icons/lu";
import { TbWorld } from "react-icons/tb";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { EmptyTabActionButton } from "renderer/screens/main/components/WorkspaceView/ContentView/TabsContent/components/EmptyTabActionButton";

interface WorkspaceEmptyStateProps {
	onOpenBrowser: () => void;
	onOpenChanges: () => void;
	onOpenChat?: (() => void) | undefined;
	onOpenQuickOpen: () => void;
	onOpenTerminal: () => void;
}

interface WorkspaceEmptyStateAction {
	display: string[];
	icon: IconType;
	id: string;
	label: string;
	onClick: () => void;
}

export function WorkspaceEmptyState({
	onOpenBrowser,
	onOpenChanges,
	onOpenChat,
	onOpenQuickOpen,
	onOpenTerminal,
}: WorkspaceEmptyStateProps) {
	const { t } = useLingui();
	const { keys: newGroupDisplay } = useHotkeyDisplay("NEW_GROUP");
	const { keys: newChatDisplay } = useHotkeyDisplay("NEW_CHAT");
	const { keys: newBrowserDisplay } = useHotkeyDisplay("NEW_BROWSER");
	const { keys: quickOpenDisplay } = useHotkeyDisplay("QUICK_OPEN");
	const { keys: openChangesDisplay } = useHotkeyDisplay("OPEN_DIFF_VIEWER");

	const actions = useMemo<Array<WorkspaceEmptyStateAction>>(
		() => [
			...(onOpenChat
				? [
						{
							id: "chat",
							label: t({ message: "Open Chat" }),
							display: newChatDisplay,
							icon: LuMessageSquare,
							onClick: onOpenChat,
						},
					]
				: []),
			{
				id: "terminal",
				label: t({
					message: "Open Terminal",
				}),
				display: newGroupDisplay,
				icon: BsTerminalPlus,
				onClick: onOpenTerminal,
			},
			{
				id: "browser",
				label: t({
					message: "Open Browser",
				}),
				display: newBrowserDisplay,
				icon: TbWorld,
				onClick: onOpenBrowser,
			},
			{
				id: "changes",
				label: t({
					message: "Open Changes",
				}),
				display: openChangesDisplay,
				icon: LuGitCompareArrows,
				onClick: onOpenChanges,
			},
			{
				id: "search-files",
				label: t({
					message: "Search Files",
				}),
				display: quickOpenDisplay,
				icon: LuSearch,
				onClick: onOpenQuickOpen,
			},
		],
		[
			newBrowserDisplay,
			newChatDisplay,
			newGroupDisplay,
			onOpenBrowser,
			onOpenChanges,
			onOpenChat,
			onOpenQuickOpen,
			onOpenTerminal,
			openChangesDisplay,
			quickOpenDisplay,
			t,
		],
	);

	return (
		<div className="@container flex min-h-0 w-full flex-1 overflow-y-auto">
			<div className="anvil-page my-auto grid max-w-4xl gap-5 py-6">
				<h2 className="font-medium text-[clamp(1.5rem,3.5cqw,2.375rem)] tracking-tight">
					<Trans>No tabs open</Trans>
				</h2>
				<div className="grid items-stretch gap-2 @min-[620px]:grid-cols-2">
					{actions.map((action) => (
						<EmptyTabActionButton
							key={action.id}
							display={action.display}
							icon={action.icon}
							label={action.label}
							onClick={action.onClick}
							className="h-auto min-h-12 min-w-0 whitespace-normal rounded-lg border border-border bg-card py-2 text-left text-foreground [&>span:first-child]:min-w-0"
						/>
					))}
				</div>
			</div>
		</div>
	);
}
