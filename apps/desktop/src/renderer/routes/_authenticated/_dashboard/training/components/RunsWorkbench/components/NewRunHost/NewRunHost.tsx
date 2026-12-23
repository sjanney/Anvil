import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useFolderFirstImport } from "renderer/routes/_authenticated/_dashboard/components/AddRepositoryModals/hooks/useFolderFirstImport";
import { useAnvilPlaces } from "../../../../../hooks/useAnvilPlaces";
import { useTestModels } from "../../../../hooks/useTestModels";
import { useTrainingRuns } from "../../../../hooks/useTrainingRuns";
import { NewRunDialog } from "../../../NewRunDialog";

interface NewRunHostProps {
	isOpen: boolean;
	dataset: string | undefined;
	defaultProjectId: string | undefined;
	onOpenChange: (isOpen: boolean) => void;
	onStarted: (runId: string) => void;
	onAskAgent: () => void;
}

/** Mounts the New run dialog while it is open, so each opening starts fresh. */
export function NewRunHost(props: NewRunHostProps) {
	return props.isOpen ? <OpenNewRun {...props} /> : null;
}

function OpenNewRun({
	dataset,
	defaultProjectId,
	onOpenChange,
	onStarted,
	onAskAgent,
}: NewRunHostProps) {
	const { t } = useLingui();
	const { projects, refreshProjects, launch, compute, computeUnavailable } =
		useTrainingRuns(true);
	const { models } = useTestModels();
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
			initialFineTune={{ dataset: dataset ?? "" }}
			downloadedModels={models
				.filter(({ kind }) => kind === "model")
				.map(({ name }) => name)}
			compute={compute}
			places={places}
			guidedAvailable={!computeUnavailable}
			isLaunching={launch.isPending}
			launchError={launch.error ? errorMessage(launch.error) : null}
			onLaunch={(input) =>
				launch.mutate(input, {
					onSuccess: (run) => {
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
