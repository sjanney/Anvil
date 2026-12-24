import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useNow } from "renderer/hooks/useNow";
import { useDatasetPreview } from "../../../hooks/useDatasetPreview";
import { useRunHistory } from "../../../hooks/useRunHistory";
import { useStartTrainingChat } from "../../../hooks/useStartTrainingChat";
import {
	prepareDatasetPrompt,
	trainDatasetPrompt,
} from "../../../utils/runPrompts";
import { isHubDataset, runDataset } from "../../utils/runDatasets";
import { DatasetView } from "../DatasetView";

const CLOCK_TICK_MS = 30_000;

export function DatasetPane({ id, back }: { id: string; back?: ReactNode }) {
	const navigate = useNavigate();
	const startChat = useStartTrainingChat();
	const history = useRunHistory();
	const preview = useDatasetPreview(isHubDataset(id) ? id : null);
	return (
		<DatasetView
			id={id}
			preview={preview.data ?? null}
			isLoading={preview.isPending}
			error={preview.error}
			runs={history.filter((run) => runDataset(run) === id)}
			now={useNow(CLOCK_TICK_MS).getTime()}
			back={back}
			onUse={() =>
				void navigate({
					to: "/training",
					search: { newRun: true, dataset: id },
				})
			}
			onPrepare={() => startChat(prepareDatasetPrompt(id))}
			onAskAgent={() => startChat(trainDatasetPrompt(id))}
			onOpenRun={(runId) =>
				void navigate({ to: "/training/$runId", params: { runId } })
			}
		/>
	);
}
