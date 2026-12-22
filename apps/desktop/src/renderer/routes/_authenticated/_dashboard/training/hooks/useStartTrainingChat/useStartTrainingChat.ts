import { useOpenNewSession } from "renderer/hooks/useOpenNewWorkspace";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";

/** Opens the new chat screen with a prompt to edit and, optionally, a base model already chosen. */
export function useStartTrainingChat() {
	const openNewSession = useOpenNewSession();
	return (prompt?: string, trainingBaseModel?: string) => {
		const draft = useNewWorkspaceDraftStore.getState();
		draft.resetDraft();
		draft.updateDraft({
			trainingBaseModel,
			...(prompt && { promptDraft: [{ type: "text", text: prompt }] }),
		});
		openNewSession();
	};
}
