import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { alert } from "@superset/ui/atoms/Alert";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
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
	const { t } = useLingui();
	const formatBytes = useFormatBytes();
	const { data: compute } = useTrainingCompute();
	const history = useRunHistory();
	const startChat = useStartTrainingChat();
	const hub = useHubModel(listed ? null : id);
	const saved = models.downloads.find((entry) => entry.id === id);
	const failed = [models.download, models.cancel, models.remove].find(
		({ error, variables }) => error && variables === id,
	);

	const confirmDelete = () => {
		const size = saved?.sizeBytes ?? null;
		alert({
			title: t`Delete this model?`,
			description:
				size === null
					? t`${id} will be removed from the Hugging Face cache on this machine. Other tools that use it must download it again.`
					: t`${id} will be removed from the Hugging Face cache on this machine, which frees ${formatBytes(size)}. Other tools that use it must download it again.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Delete`,
					variant: "destructive",
					onClick: () => models.remove.mutate(id, { onSuccess: onDeleted }),
				},
			],
		});
	};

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
			onDelete={confirmDelete}
			onFineTune={() => startChat(BASE_MODEL_PROMPT, id)}
		/>
	);
}
