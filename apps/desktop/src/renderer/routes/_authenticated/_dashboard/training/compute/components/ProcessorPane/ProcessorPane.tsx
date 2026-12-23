import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useAnvilRun } from "../../../../hooks/useAnvilRun";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import type { TrainingRunRow } from "../../../types";
import { fitParameters } from "../../../utils/fitParameters";
import {
	latestSample,
	metricFormat,
	metricLabel,
} from "../../../utils/runMetrics";
import { useProcessorName } from "../../hooks/useProcessorName";
import {
	isBusy,
	type Processor,
	processorsOfRun,
} from "../../utils/processors";
import type { QueuedRun } from "../../utils/runQueue";
import { ComputePane } from "../ComputePane";
import { ComputeVerdict } from "../ComputeVerdict";
import { NewRunButton } from "../NewRunButton";
import { ProcessorHistory } from "../ProcessorHistory";
import { ProcessorRuns } from "../ProcessorRuns";
import { type Range, RangeToggle } from "../RangeToggle";
import { WaitingRuns } from "../WaitingRuns";

const MIB = 1024 ** 2;
/** A desktop uses less than this on its GPU. */
const NOTABLE_SHARE = 0.1;

/** One GPU, or the CPU: what it does now, its history, and its runs. */
export function ProcessorPane({
	processor,
	processors,
	runs,
	queue,
	now,
	range,
	onRangeChange,
	back,
}: {
	processor: Processor;
	processors: Processor[];
	runs: TrainingRunRow[];
	queue: QueuedRun[];
	now: number;
	range: Range;
	onRangeChange: (range: Range) => void;
	back?: ReactNode;
}) {
	const formatBytes = useFormatBytes();
	const { formatNumber } = useFormat();
	const nameOf = useProcessorName();
	const { kind, usedBytes, totalBytes, utilization } = processor;
	const localCount = processors.filter(
		({ place }) => place.kind === "local",
	).length;
	const isHere = (run: TrainingRunRow) =>
		processorsOfRun(run, processors).includes(processor.id);
	const ownRuns = runs.filter(isHere);
	const active = ownRuns.find(isBusy);
	const activeName = active?.spec.name;
	const { run: record } = useAnvilRun(active?.id ?? null);
	const latest = latestSample(record?.progress?.samples);
	const freeBytes =
		usedBytes === null || totalBytes === null ? null : totalBytes - usedBytes;
	const isShared =
		kind === "gpu" &&
		!active &&
		usedBytes !== null &&
		totalBytes !== null &&
		usedBytes / totalBytes > NOTABLE_SHARE;
	const fits =
		active || (kind === "gpu" && freeBytes === null)
			? null
			: kind === "gpu"
				? fitParameters({
						memoryBytes: 0,
						gpus: [
							{
								id: 0,
								name: "",
								memoryMiB: (freeBytes ?? 0) / MIB,
								usedMiB: null,
								utilization: null,
							},
						],
					})
				: fitParameters({ gpus: [], memoryBytes: totalBytes ?? 0 });

	const watts = (value: number) =>
		formatNumber(value, { maximumFractionDigits: 0 });
	const facts = [
		{
			key: "usage",
			label: <Trans>Usage</Trans>,
			value:
				utilization === null
					? null
					: formatNumber(utilization / 100, {
							style: "percent",
							maximumFractionDigits: 0,
						}),
		},
		{
			key: "memory",
			label: <Trans>Memory</Trans>,
			value:
				usedBytes === null || totalBytes === null ? null : (
					<Trans>
						{formatBytes(usedBytes)} of {formatBytes(totalBytes)}
					</Trans>
				),
		},
		{
			key: "temperature",
			label: <Trans>Temperature</Trans>,
			value:
				processor.temperatureC === null
					? null
					: formatNumber(processor.temperatureC, {
							style: "unit",
							unit: "celsius",
						}),
		},
		{
			key: "power",
			label: <Trans context="electric power of a GPU">Power</Trans>,
			value:
				processor.powerW === null ? null : processor.powerLimitW === null ? (
					<Trans context="watts">{watts(processor.powerW)} W</Trans>
				) : (
					<Trans context="watts">
						{watts(processor.powerW)} of {watts(processor.powerLimitW)} W
					</Trans>
				),
		},
	].filter(({ value }) => value !== null);

	return (
		<ComputePane
			back={back}
			title={
				<>
					{nameOf(processor)}{" "}
					{kind !== "apple" && processor.name && (
						<span className="ml-1 font-normal text-muted-foreground">
							{processor.name}
						</span>
					)}
				</>
			}
			actions={
				<>
					{processor.historyId !== null && (
						<RangeToggle value={range} onChange={onRangeChange} />
					)}
					<NewRunButton />
				</>
			}
		>
			{active ? (
				<ComputeVerdict
					title={
						<Link
							to="/training/$runId"
							params={{ runId: active.id }}
							className="hover:underline"
						>
							<Trans>Training {activeName}</Trans>
						</Link>
					}
				>
					{latest && (
						<span className="tabular-nums">
							<Trans>
								Step {formatNumber(latest.step)}. {metricLabel(latest.key)}{" "}
								{formatNumber(
									latest.value,
									metricFormat(latest.key, latest.value),
								)}
								.
							</Trans>{" "}
						</span>
					)}
					{kind === "gpu" && freeBytes !== null && (
						<Trans>{formatBytes(freeBytes)} of memory is free.</Trans>
					)}
				</ComputeVerdict>
			) : isShared ? (
				<ComputeVerdict
					title={
						<Trans>
							Ready for a run, with {formatBytes(freeBytes ?? 0)} of memory
						</Trans>
					}
				>
					<Trans>
						Something other than a run uses {formatBytes(usedBytes)} here. A run
						can be slower until it stops.
					</Trans>
				</ComputeVerdict>
			) : (
				<ComputeVerdict title={<Trans>Ready for a run</Trans>}>
					{kind === "apple" ? (
						<Trans>
							The GPU shares its memory with the rest of this Mac. Runs go one
							at a time.
						</Trans>
					) : kind === "cpu" ? (
						localCount > 1 ? (
							<Trans>
								Runs without a GPU go one at a time. GPU runs do not wait for
								them.
							</Trans>
						) : (
							<Trans>
								Anvil found no GPU, so runs use the CPU, one at a time.
							</Trans>
						)
					) : null}
				</ComputeVerdict>
			)}
			{processor.historyId !== null && (
				<ProcessorHistory
					processor={processor}
					minutes={range}
					className="h-56"
				/>
			)}
			{(facts.length > 0 || !!fits) && (
				<div className="grid gap-6 @min-[560px]:grid-cols-2">
					{facts.length > 0 && (
						<section>
							<h3 className="text-muted-foreground text-xs">
								<Trans>Right now</Trans>
							</h3>
							<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 pt-1 text-[13px] leading-7">
								{facts.map(({ key, label, value }) => (
									<div key={key} className="contents">
										<dt className="text-muted-foreground">{label}</dt>
										<dd className="tabular-nums">{value}</dd>
									</div>
								))}
							</dl>
						</section>
					)}
					{!!fits && (
						<section>
							<h3 className="text-muted-foreground text-xs">
								{kind === "gpu" ? (
									<Trans>What fits in the free memory</Trans>
								) : (
									<Trans>What fits in the memory</Trans>
								)}
							</h3>
							<p className="pt-1.5 text-[13px]">
								<Trans>
									A model of up to{" "}
									{formatNumber(fits, {
										notation: "compact",
										maximumFractionDigits: 1,
									})}{" "}
									parameters, with room to fine-tune it.
								</Trans>
							</p>
							<Link
								to="/training/models"
								className="text-[13px] text-link hover:underline"
							>
								<Trans>Find a model</Trans>
							</Link>
						</section>
					)}
				</div>
			)}
			<ProcessorRuns runs={ownRuns} now={now} />
			{queue.some(({ run }) => isHere(run)) && (
				<WaitingRuns
					queue={queue.filter(({ run }) => isHere(run))}
					processors={processors}
				/>
			)}
		</ComputePane>
	);
}
