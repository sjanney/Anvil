import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
	LuArrowUpRight,
	LuDownload,
	LuLayers,
	LuPlay,
	LuSparkles,
	LuTrash2,
	LuX,
} from "react-icons/lu";
import { ModelIcon } from "../../../../components/ModelIcon";
import type { HubDownloadStatus } from "../../../components/HubBrowser";
import { TrainingPaneHeader } from "../../../components/TrainingPaneHeader";
import type { HubEntry } from "../../../hooks/useHubCatalog";
import { weightBytes } from "../../../utils/hubModel";
import type { TrainingMemory } from "../../../utils/trainingMemory";
import { modelFit } from "../../utils/modelFit";
import type { ModelResult } from "../../utils/modelResults";
import { MemoryBar } from "./components/MemoryBar";
import { ModelFacts } from "./components/ModelFacts";
import { ModelResults } from "./components/ModelResults";
import { ModelUses } from "./components/ModelUses";
import { type DownloadProgress, ModelVerdict } from "./components/ModelVerdict";

const TEXT_TASKS = ["text-generation", "image-text-to-text"];

export interface ModelViewProps {
	id: string;
	/** Null when Hugging Face did not answer, which is normal without a network. */
	entry: HubEntry | null;
	isLoading: boolean;
	download?: {
		status: HubDownloadStatus;
		sizeBytes: number | null;
		textGeneration: boolean;
		progress?: DownloadProgress | null;
	};
	/** False while a request to download is sent. */
	canDownload: boolean;
	memory: TrainingMemory | null;
	freeDiskBytes: number | null;
	results: ModelResult[];
	/** Set when the list is hidden, to go back to it. */
	back?: ReactNode;
	problem?: ReactNode;
	onDownload: () => void;
	onCancelDownload: () => void;
	onDelete: () => void;
	onFineTune: () => void;
	onAskAgent: () => void;
}

export function ModelView({
	id,
	entry,
	isLoading,
	download,
	canDownload,
	memory,
	freeDiskBytes,
	results,
	back,
	problem,
	onDownload,
	onCancelDownload,
	onDelete,
	onFineTune,
	onAskAgent,
}: ModelViewProps) {
	const { t } = useLingui();
	const separator = id.indexOf("/");
	const isHere = download?.status === "downloaded";
	const isTextModel =
		!!download?.textGeneration || TEXT_TASKS.includes(entry?.task ?? "");
	const bytes = (entry && weightBytes(entry)) ?? download?.sizeBytes ?? null;
	const fit =
		bytes !== null && memory
			? modelFit(bytes, memory, entry?.parameters ?? undefined)
			: null;
	const peaks = results.flatMap(({ peakMemoryBytes }) => peakMemoryBytes ?? []);

	return (
		<div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
			<TrainingPaneHeader
				back={back}
				parent={separator > 0 ? id.slice(0, separator) : undefined}
				title={id.slice(separator + 1)}
				actions={
					<>
						<Button
							asChild
							variant="ghost"
							size="icon-xs"
							className="text-muted-foreground"
						>
							<a
								href={new URL(`/${id}`, "https://huggingface.co").toString()}
								target="_blank"
								rel="noreferrer"
								aria-label={t`Open on Hugging Face`}
							>
								<LuArrowUpRight aria-hidden className="size-3.5" />
							</a>
						</Button>
						{isHere && (
							<Button
								variant="ghost"
								size="icon-xs"
								className="text-muted-foreground"
								aria-label={t`Delete ${id}`}
								onClick={onDelete}
							>
								<LuTrash2 aria-hidden className="size-3.5" />
							</Button>
						)}
						{download?.status === "downloading" ||
						download?.status === "queued" ? (
							<Button size="xs" variant="outline" onClick={onCancelDownload}>
								<LuX aria-hidden />
								<Trans>Cancel download</Trans>
							</Button>
						) : isHere ? (
							isTextModel && (
								<Button asChild size="xs" variant="outline">
									<Link to="/training/playground" search={{ model: id }}>
										<LuPlay aria-hidden />
										<Trans>Try it</Trans>
									</Link>
								</Button>
							)
						) : (
							<Button
								size="xs"
								variant="outline"
								disabled={!canDownload}
								onClick={onDownload}
							>
								<LuDownload aria-hidden />
								<Trans>Download</Trans>
							</Button>
						)}
						<Button size="xs" variant="outline" onClick={onAskAgent}>
							<LuSparkles aria-hidden />
							<Trans>Ask an agent</Trans>
						</Button>
						<Button size="xs" onClick={onFineTune}>
							<LuLayers aria-hidden />
							<Trans>Fine-tune</Trans>
						</Button>
					</>
				}
			/>
			<div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-10">
				<div className="flex max-w-4xl flex-col gap-6">
					{isLoading ? (
						<div className="space-y-3" aria-busy>
							<Skeleton className="h-5 w-72" />
							<Skeleton className="h-4 w-96 max-w-full" />
							<Skeleton className="h-3.5 w-full" />
						</div>
					) : (
						<>
							<div className="flex items-start gap-3">
								<ModelIcon id={id} />
								<ModelVerdict
									weightBytes={bytes}
									fit={fit}
									memory={memory}
									isTextModel={isTextModel}
									isGated={!!entry?.gated}
									status={download?.status}
									progress={download?.progress}
									freeDiskBytes={freeDiskBytes}
								/>
							</div>
							{problem}
							{fit && bytes !== null && memory && (
								<MemoryBar
									weightBytes={bytes}
									fit={fit}
									memory={memory}
									peakBytes={peaks.length > 0 ? Math.max(...peaks) : null}
								/>
							)}
							{isTextModel && fit && bytes !== null && memory && (
								<ModelUses weightBytes={bytes} fit={fit} memory={memory} />
							)}
							{results.length > 0 && <ModelResults results={results} />}
							{entry && <ModelFacts entry={entry} />}
						</>
					)}
				</div>
			</div>
		</div>
	);
}
