import { draftText } from "@superset/chat-ui/PromptInput";
import { useOpenNewSession } from "renderer/hooks/useOpenNewWorkspace";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";

/** The last prompt that a button wrote. Without an edit, the next button may replace it. */
let written = "";

/** Opens the new chat screen with a prompt to edit and, optionally, a base model already chosen. */
export function useStartTrainingChat() {
	const openNewSession = useOpenNewSession();
	return (prompt = "", trainingBaseModel?: string) => {
		const draft = useNewWorkspaceDraftStore.getState();
		const text = draftText(draft.promptDraft).trim();
		const isOwn =
			draft.promptAttachments.length > 0 || (text !== "" && text !== written);
		if (isOwn) {
			draft.updateDraft({
				...(trainingBaseModel && { trainingBaseModel }),
				...(!text.includes(prompt) && {
					promptDraft: [...draft.promptDraft, { type: "text", text: prompt }],
				}),
			});
		} else {
			draft.resetDraft();
			draft.updateDraft({
				trainingBaseModel,
				...(prompt && { promptDraft: [{ type: "text", text: prompt }] }),
			});
			written = prompt.trim();
		}
		openNewSession();
	};
}
