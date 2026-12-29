import { useCallback, useEffect, useMemo, useRef } from "react";
import {
	createPaneScrollStateKey,
	getPaneScrollState,
	savePaneScrollState,
} from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/state/paneScrollStateCache";
import { CodeEditor } from "renderer/routes/_authenticated/components/CodeEditor";
import type { CodeEditorAdapter } from "renderer/routes/_authenticated/components/CodeEditor/CodeEditorAdapter";
import { detectLanguage } from "shared/detect-language";
import { registerCodeSelection } from "../../../../../stores/codeSelectionRegistry";
import type { ViewProps } from "../../types";

import { usePendingFilePosition } from "./hooks/usePendingFilePosition";

export function CodeView({
	document,
	filePath,
	workspaceId,
	paneId,
	isActive,
	pendingPosition,
	onPositionRevealed,
}: ViewProps) {
	const editorRef = useRef<CodeEditorAdapter | null>(null);
	// ANVIL: the pane's menu offers "Add to chat" for the selection.
	useEffect(
		() =>
			registerCodeSelection(
				paneId,
				() => editorRef.current?.getSelectedCode() ?? null,
			),
		[paneId],
	);
	usePendingFilePosition({
		editorRef,
		isReady: document.content.kind === "text",
		isActive,
		pendingPosition,
		onPositionRevealed,
	});
	// Quick Open replaces preview panes with new pane IDs, so the file path is
	// the stable editor identity when a user switches away and back.
	const scrollStateKey = useMemo(
		() =>
			createPaneScrollStateKey({
				workspaceId,
				viewId: "editor",
				resourceId: filePath,
			}),
		[workspaceId, filePath],
	);
	const initialScrollPosition = useMemo(
		() => getPaneScrollState(scrollStateKey),
		[scrollStateKey],
	);
	const handleScrollPositionChange = useCallback(
		(position: { scrollTop: number; scrollLeft: number }) => {
			savePaneScrollState(scrollStateKey, position);
		},
		[scrollStateKey],
	);

	if (document.content.kind !== "text") {
		return null;
	}

	return (
		<CodeEditor
			key={document.id}
			value={document.content.value}
			language={detectLanguage(filePath)}
			filePath={filePath}
			onChange={(next) => document.setContent(next)}
			onSave={() => void document.save()}
			editorRef={editorRef}
			initialScrollPosition={
				pendingPosition ? undefined : initialScrollPosition
			}
			onScrollPositionChange={handleScrollPositionChange}
			fillHeight
		/>
	);
}
