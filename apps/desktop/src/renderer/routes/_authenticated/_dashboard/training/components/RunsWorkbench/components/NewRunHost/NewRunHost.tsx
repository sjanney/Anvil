import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useState } from "react";
import { useFolderFirstImport } from "renderer/routes/_authenticated/_dashboard/components/AddRepositoryModals/hooks/useFolderFirstImport";
import { useAnvilPlaces } from "../../../../../hooks/useAnvilPlaces";
import {
	clearDrafts,
	setDraft,
	updateDraft,
} from "../../../../hooks/useDraftState";
import { useTestModels } from "../../../../hooks/useTestModels";
import { useTrainingRuns } from "../../../../hooks/useTrainingRuns";
import type { RunRecord } from "../../../../types";
import { NewRunDialog } from "../../../NewRunDialog";
import { DataCheck } from "../../../NewRunDialog/components/DataCheck";
import { FilesToSave } from "../../../NewRunDialog/components/FilesToSave";
import type { RecipeDrafts } from "../../../NewRunDialog/recipes";
import { TrainingSetup } from "../../../TrainingSetup";
import { changeRunDrafts } from "./utils/changeRunDrafts";

const DRAFT = "newRun";
/** Apart from the form above, so that what was typed there stays. */
const CHANGE_DRAFT = "changeRun";

interface NewRunHostProps {
	isOpen: boolean;
	dataset: string | undefined;
	model: string | undefined;
	/** The run whose settings fill the form. */
	from?: RunRecord | null;
	defaultProjectId: string | undefined;
	onOpenChange: (isOpen: boolean) => void;
	onStarted: (runId: string) => void;
	onAskAgent: () => void;
}

/** Mounts the New run dialog while it is open. What was typed stays until a run starts. */
export function NewRunHost(props: NewRunHostProps) {
	return props.isOpen ? <OpenNewRun {...props} /> : null;
}

function OpenNewRun({
	dataset,
	model,
	from,
	defaultProjectId,
	onOpenChange,
	onStarted,
	onAskAgent,
}: NewRunHostProps) {
	const { t } = useLingui();
	const draftKey = from ? CHANGE_DRAFT : DRAFT;
	// Another page chose what to train, over what the form held.
	useState(() => {
		if (from) {
			clearDrafts(`${CHANGE_DRAFT}.`);
			for (const [field, value] of Object.entries(changeRunDrafts(from)))
				setDraft(`${CHANGE_DRAFT}.${field}`, value);
			return;
		}
		if (!dataset && !model) return;
		clearDrafts(`${DRAFT}.recipe`);
		clearDrafts(`${DRAFT}.advanced`);
		clearDrafts(`${DRAFT}.name`);
		updateDraft<RecipeDrafts>(`${DRAFT}.forms`, {}, (forms) => ({
			...forms,
			lora: {
				...forms.lora,
				...(dataset && { dataset }),
				...(model && { model }),
			},
		}));
	});
	const { projects, refreshProjects, launch, compute, computeUnavailable } =
		useTrainingRuns(true);
	const { models: tested } = useTestModels();
	const places = useAnvilPlaces();
	const folderImport = useFolderFirstImport({
		onError: (message) => toast.error(t`Import failed: ${message}`),
	});
	return (
		<NewRunDialog
			open
			onOpenChange={onOpenChange}
			projects={projects}
			defaultProjectId={defaultProjectId}
			filesToSave={(projectId) => <FilesToSave projectId={projectId} />}
			draftKey={draftKey}
			downloadedModels={tested
				.filter(({ kind }) => kind === "model")
				.map(({ name }) => name)}
			compute={compute}
			places={places}
			setup={<TrainingSetup />}
			dataCheck={(input) => <DataCheck {...input} />}
			guidedAvailable={!computeUnavailable}
			isLaunching={launch.isPending}
			launchError={launch.error ? errorMessage(launch.error) : null}
			onLaunch={(input) =>
				launch.mutate(input, {
					onSuccess: (run) => {
						clearDrafts(`${draftKey}.`);
						onOpenChange(false);
						if (run) onStarted(run.id);
					},
				})
			}
			onAskAgent={() => {
				onOpenChange(false);
				onAskAgent();
			}}
			onAddProject={async () => {
				if (await folderImport.start()) refreshProjects();
			}}
		/>
	);
}
