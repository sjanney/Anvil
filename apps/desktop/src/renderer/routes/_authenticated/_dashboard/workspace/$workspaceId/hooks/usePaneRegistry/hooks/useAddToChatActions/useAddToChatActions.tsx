import { useLingui } from "@lingui/react/macro";
import type {
	ContextMenuActionConfig,
	RendererContext,
	WorkspaceStore,
} from "@superset/panes";
import { workspaceTrpc } from "@superset/workspace-client";
import { useMemo } from "react";
import { LuTextQuote } from "react-icons/lu";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import type {
	FilePaneData,
	PaneViewerData,
	TerminalPaneData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { StoreApi } from "zustand/vanilla";
import { filePlace } from "../../components/ChatSession/utils/filePlace";
import type { ChatComposerTarget } from "../../stores/chatComposerStore";
import { readCodeSelection } from "../../stores/codeSelectionRegistry";
import { addToChat } from "./utils/addToChat";
import { codeQuote, terminalQuote } from "./utils/chatQuotes";

type MenuAction = ContextMenuActionConfig<PaneViewerData>;
type PaneStore = StoreApi<WorkspaceStore<PaneViewerData>>;

/** Menu entries that put what is selected in a pane into the chat used last. */
export function useAddToChatActions({
	workspaceId,
	store,
	linkedStores,
	revealLinkedStores,
	openNewChat,
}: {
	workspaceId: string;
	store: PaneStore;
	linkedStores?: PaneStore[] | undefined;
	revealLinkedStores?: (() => void) | undefined;
	openNewChat: () => Promise<unknown>;
}): {
	addCodeToChat: MenuAction;
	addTerminalToChat: MenuAction;
} {
	const { t } = useLingui();
	const utils = workspaceTrpc.useUtils();

	return useMemo(() => {
		const send = (add: (chat: ChatComposerTarget) => void) =>
			void addToChat({
				workspaceId,
				areas: [
					{ store },
					...(linkedStores ?? []).map((linked) => ({
						store: linked,
						reveal: revealLinkedStores,
					})),
				],
				openNewChat,
				add,
			});
		const terminalText = (ctx: RendererContext<PaneViewerData>) =>
			terminalRuntimeRegistry.getSelection(
				(ctx.pane.data as TerminalPaneData).terminalId,
				ctx.pane.id,
			);
		const entry = {
			key: "add-to-chat",
			label: t({ message: "Add to chat" }),
			icon: <LuTextQuote />,
		};
		return {
			addCodeToChat: {
				...entry,
				disabled: (ctx) => !readCodeSelection(ctx.pane.id),
				onSelect: (ctx) => {
					const selection = readCodeSelection(ctx.pane.id);
					if (!selection) return;
					const place = filePlace(
						(ctx.pane.data as FilePaneData).filePath,
						utils.workspace.get.getData({ id: workspaceId })?.worktreePath ??
							undefined,
					);
					const quote = codeQuote(
						place.relativePath ?? place.absolutePath,
						selection,
					);
					send((chat) => chat.addQuote(quote));
				},
			},
			addTerminalToChat: {
				...entry,
				disabled: (ctx) => !terminalText(ctx).trim(),
				onSelect: (ctx) => {
					const text = terminalText(ctx);
					if (!text.trim()) return;
					const quote = terminalQuote(text);
					send((chat) => {
						if (quote) chat.addQuote(quote);
						else
							chat.addFiles([
								new File([text], "terminal-output.txt", {
									type: "text/plain",
								}),
							]);
					});
				},
			},
		};
	}, [
		t,
		utils,
		workspaceId,
		store,
		linkedStores,
		revealLinkedStores,
		openNewChat,
	]);
}
