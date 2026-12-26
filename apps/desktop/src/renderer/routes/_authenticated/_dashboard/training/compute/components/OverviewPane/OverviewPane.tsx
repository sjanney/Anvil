import { LORA_DISK_GIB } from "@anvil/core";
import { Plural, Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { DiskLimitButton } from "../../../../components/DiskLimitButton";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import { isContactLost, isLocalRun } from "../../../../utils/runPlace";
import { PaneSummary } from "../../../components/PaneSummary";
import type { TrainingRunRow } from "../../../types";
import { useProcessorName } from "../../hooks/useProcessorName";
import {
	isBusy,
	type Processor,
	processorsOfRun,
} from "../../utils/processors";
import type { QueuedRun } from "../../utils/runQueue";
import { ComputePane } from "../ComputePane";
import { NewRunButton } from "../NewRunButton";
import { ProcessorHistory } from "../ProcessorHistory";
import { type Range, RangeToggle } from "../RangeToggle";
import { RunTimeline } from "../RunTimeline";
import { WaitingRuns } from "../WaitingRuns";

const FINE_TUNE_DISK_BYTES = LORA_DISK_GIB * 1024 ** 3;

/** Can this machine take a run now, what happened on it, and what waits. */
export function OverviewPane({
	processors,
	runs,
	queue,
	freeDiskBytes,
	minFreeDiskBytes,
	now,
	range,
	onRangeChange,
	onOpen,
	back,
}: {
	processors: Processor[];
	runs: TrainingRunRow[];
	queue: QueuedRun[];
	freeDiskBytes: number | null;
	minFreeDiskBytes: number;
	now: number;
	range: Range;
	onRangeChange: (range: Range) => void;
	onOpen: (processorId: string) => void;
	back?: ReactNode;
}) {
	const formatBytes = useFormatBytes();
	const { formatList } = useFormat();
	const nameOf = useProcessorName();
	const local = processors.filter(({ place }) => place.kind === "local");
	const measured = local.filter(({ historyId }) => historyId !== null);
	const gpus = local.filter(({ kind }) => kind === "gpu");
	const main = gpus.length > 0 ? gpus : local;
	const active = runs.filter((run) => isBusy(run) && isLocalRun(run));
	const lost = runs.filter(isContactLost);
	const used = new Set(
		active.flatMap((run) => processorsOfRun(run, processors)),
	);
	const free = main.filter(({ id }) => !used.has(id));
	const isDiskLow = freeDiskBytes !== null && freeDiskBytes < minFreeDiskBytes;
	const canFineTune =
		freeDiskBytes !== null && freeDiskBytes >= FINE_TUNE_DISK_BYTES;
	const activeName = active.at(0)?.spec.name;

	const title =
		gpus.length === 0 ? (
			activeName ? (
				<Trans>Training {activeName}</Trans>
			) : (
				<Trans>This machine can take a run</Trans>
			)
		) : free.length === 0 ? (
			<Plural
				value={gpus.length}
				one="The GPU is training"
				other="All # GPUs are training"
			/>
		) : free.length === gpus.length ? (
			<Plural
				value={gpus.length}
				one="The GPU can take a run"
				other="All # GPUs can take a run"
			/>
		) : (
			<Trans>
				{formatList(free.map(nameOf), { type: "conjunction" })} can take a run
			</Trans>
		);

	return (
		<ComputePane
			back={back}
			title={<Trans>Overview</Trans>}
			actions={
				<>
					{measured.length > 0 && (
						<RangeToggle value={range} onChange={onRangeChange} />
					)}
					<NewRunButton />
				</>
			}
		>
			{isDiskLow ? (
				<PaneSummary
					title={
						canFineTune ? (
							<Trans>Some runs wait for disk space</Trans>
						) : (
							<Trans>New runs wait for disk space</Trans>
						)
					}
				>
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
						{canFineTune ? (
							<Trans>
								{formatBytes(freeDiskBytes)} is free now. A fine-tune starts
								with {formatBytes(FINE_TUNE_DISK_BYTES)}, and a run of your own
								script with {formatBytes(minFreeDiskBytes)}.
							</Trans>
						) : (
							<Trans>
								A run starts when {formatBytes(minFreeDiskBytes)} is free, and{" "}
								{formatBytes(freeDiskBytes)} is free now.
							</Trans>
						)}
						<DiskLimitButton />
					</div>
				</PaneSummary>
			) : (
				<PaneSummary title={title}>
					{queue.length > 0 && (
						<>
							<Plural
								value={queue.length}
								one="# run is waiting."
								other="# runs are waiting."
							/>{" "}
						</>
					)}
					{lost.length > 0 && (
						<>
							<Plural
								value={lost.length}
								one="Anvil lost contact with # run. It may still be training."
								other="Anvil lost contact with # runs. They may still be training."
							/>{" "}
						</>
					)}
					{gpus.length > 0 &&
						free.map((gpu) =>
							gpu.totalBytes === null || gpu.usedBytes === null ? null : (
								<span key={gpu.id}>
									<Trans>
										{nameOf(gpu)} has{" "}
										{formatBytes(gpu.totalBytes - gpu.usedBytes)} of free
										memory.
									</Trans>{" "}
								</span>
							),
						)}
				</PaneSummary>
			)}
			{measured.length > 0 && (
				<div
					className={cn(
						"grid min-w-0 gap-4",
						measured.length > 1 && "@min-[680px]:grid-cols-2",
					)}
				>
					{measured.map((processor) => (
						<ProcessorHistory
							key={processor.id}
							processor={processor}
							minutes={range}
							title={
								<button
									type="button"
									onClick={() => onOpen(processor.id)}
									className="font-medium hover:underline"
								>
									{nameOf(processor)}
								</button>
							}
						/>
					))}
				</div>
			)}
			<RunTimeline
				processors={processors}
				runs={runs}
				now={now}
				onOpen={onOpen}
			/>
			<WaitingRuns queue={queue} processors={processors} />
		</ComputePane>
	);
}
