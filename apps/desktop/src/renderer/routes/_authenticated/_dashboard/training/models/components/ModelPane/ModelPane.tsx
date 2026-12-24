import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTrainingCompute } from "../../../../hooks/useTrainingCompute";
import type { HubEntry } from "../../../hooks/useHubCatalog";
import { useHubModel } from "../../../hooks/useHubModel";
import type { useModelDownloads } from "../../../hooks/useModelDownloads";
import { useRunHistory } from "../../../hooks/useRunHistory";
import { useStartTrainingChat } from "../../../hooks/useStartTrainingChat";
import { BASE_MODEL_PROMPT } from "../../../utils/runPrompts";
import { trainingMemory } from "../../../utils/trainingMemory";
import { modelResults } from "../../utils/modelResults";
import { ModelView } from "../ModelView";

export function ModelPane({
	id,
	listed,
	models,
	back,
	onDeleted,
}: {
	id: string;
	/** What the list already knows about this model. */
	listed: HubEntry | undefined;
	models: ReturnType<typeof useModelDownloads>;
	back?: ReactNode;
	onDeleted: () => void;
}) {
	const navigate = useNavigate();
	const { data: compute } = useTrainingCompute();
	const history = useRunHistory();
	const startChat = useStartTrainingChat();
	const hub = useHubModel(listed ? null : id);
	const saved = models.downloads.find((entry) => entry.id === id);
	const failed = [models.download, models.cancel, models.remove].find(
		({ error, variables }) => error && variables === id,
	);

	return (
		<ModelView
			id={id}
			entry={listed ?? hub.data ?? null}
			isLoading={!listed && !saved && hub.isPending}
			download={saved}
			canDownload={!models.active && !models.download.isPending}
			memory={trainingMemory(compute)}
			freeDiskBytes={compute?.freeDiskBytes ?? null}
			results={modelResults(id, history)}
			back={back}
			problem={
				failed ? (
					<p role="alert" className="text-[13px] text-destructive">
						{errorMessage(failed.error)}
					</p>
				) : hub.error && !listed ? (
					<div
						role="alert"
						className="flex flex-wrap items-center gap-3 text-[13px] text-muted-foreground"
					>
						{errorMessage(hub.error)}
						<Button
							size="xs"
							variant="outline"
							onClick={() => void hub.refetch()}
						>
							<Trans>Retry</Trans>
						</Button>
					</div>
				) : null
			}
			onDownload={() => models.download.mutate(id)}
			onCancelDownload={() => models.cancel.mutate(id)}
			onDelete={() => models.confirmRemove(id, onDeleted)}
			onFineTune={() =>
				void navigate({
					to: "/training",
					search: { newRun: true, model: id },
				})
			}
			onAskAgent={() => startChat(BASE_MODEL_PROMPT, id)}
		/>
	);
}
