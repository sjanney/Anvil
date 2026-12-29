import { useLingui } from "@lingui/react/macro";
import type { ContextMenuActionConfig, RendererContext } from "@superset/panes";
import { workspaceTrpc } from "@superset/workspace-client";
import { useMemo } from "react";
import { LuTextQuote } from "react-icons/lu";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import type {
	FilePaneData,
	PaneViewerData,
	TerminalPaneData,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import { filePlace } from "../../components/ChatSession/utils/filePlace";
import {
	lastActiveChatComposer,
	useChatComposerStore,
} from "../../stores/chatComposerStore";
import { readCodeSelection } from "../../stores/codeSelectionRegistry";
import { codeQuote, terminalQuote } from "./utils/chatQuotes";

type MenuAction = ContextMenuActionConfig<PaneViewerData>;

/** Menu entries that put what is selected in a pane into the chat used last. */
export function useAddToChatActions(workspaceId: string): {
	addCodeToChat: MenuAction;
	addTerminalToChat: MenuAction;
} {
	const { t } = useLingui();
	const utils = workspaceTrpc.useUtils();

	return useMemo(() => {
		const chat = () =>
			lastActiveChatComposer(
				useChatComposerStore.getState().composers,
				workspaceId,
			);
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
				disabled: (ctx) => !chat() || !readCodeSelection(ctx.pane.id),
				onSelect: (ctx) => {
					const target = chat();
					const selection = readCodeSelection(ctx.pane.id);
					if (!target || !selection) return;
					const { filePath } = ctx.pane.data as FilePaneData;
					const place = filePlace(
						filePath,
						utils.workspace.get.getData({ id: workspaceId })?.worktreePath ??
							undefined,
					);
					target.addQuote(
						codeQuote(place.relativePath ?? place.absolutePath, selection),
					);
					target.reveal();
				},
			},
			addTerminalToChat: {
				...entry,
				disabled: (ctx) => !chat() || !terminalText(ctx).trim(),
				onSelect: (ctx) => {
					const target = chat();
					const text = terminalText(ctx);
					if (!target || !text.trim()) return;
					const quote = terminalQuote(text);
					if (quote) target.addQuote(quote);
					else
						target.addFiles([
							new File([text], "terminal-output.txt", { type: "text/plain" }),
						]);
					target.reveal();
				},
			},
		};
	}, [t, utils, workspaceId]);
}
