import type { CompareCard, RunMetricSample, RunSpec } from "@anvil/core";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@superset/ui/chart";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import {
	CartesianGrid,
	Line,
	LineChart,
	ReferenceLine,
	XAxis,
	YAxis,
} from "recharts";
import { RUN_COLORS } from "../../../../../../training/components/RunProgressChart";
import {
	alignedMetricFormat,
	defaultMetric,
	metricFormat,
	metricLabel,
} from "../../../../../../training/utils/runMetrics";
import type { ChatCardChrome } from "../../../../types";
import { stepQuote } from "../../../../utils/cardQuotes";
import { curvePoints, valueNear } from "../../../../utils/curvePoints";
import { ChatCardFrame } from "../../../ChatCardFrame";
import { ChatCardNotice } from "../../../ChatCardNotice";
import { ChatCardSegments } from "../../../ChatCardSegments";
import { ChatCardTable } from "../../../ChatCardTable";

const MAX_SEGMENTS = 3;
const TABLE_ROWS = 12;

export interface ComparedRun {
	id: string;
	spec: Pick<RunSpec, "name">;
	progress?: { samples: RunMetricSample[] };
}

export function CompareCardView({
	card,
	chrome,
	runs,
	onOpen,
}: {
	card: CompareCard;
	chrome: ChatCardChrome;
	runs: readonly ComparedRun[];
	onOpen: () => void;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const series = runs.map(({ progress }) => progress?.samples ?? []);
	const metrics = [
		...new Set(
			series.flatMap((samples) =>
				samples.flatMap(({ values }) => Object.keys(values)),
			),
		),
	].sort();
	const [chosenMetric, setMetric] = useState(card.metric);
	const [range, setRange] = useState<"all" | "from">(
		card.from_step ? "from" : "all",
	);
	const [chosenStep, setStep] = useState(card.mark?.step);
	const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

	const metric =
		chosenMetric && metrics.includes(chosenMetric)
			? chosenMetric
			: defaultMetric(metrics);
	const title = card.title ?? t({ message: "Training runs" });
	const points = metric
		? curvePoints(series, metric, range === "from" ? card.from_step : 0)
		: [];
	const lastStep = points.at(-1)?.step;
	if (!metric || lastStep === undefined)
		return (
			<ChatCardFrame
				title={title}
				chrome={chrome}
				actions={
					<Button size="sm" variant="ghost" onClick={onOpen}>
						<Trans>Open comparison</Trans>
					</Button>
				}
			>
				<ChatCardNotice>
					<Trans>No progress was recorded for these steps.</Trans>
				</ChatCardNotice>
			</ChatCardFrame>
		);

	const step = Math.min(
		Math.max(chosenStep ?? lastStep, points[0]?.step ?? 0),
		lastStep,
	);
	const number = (value: number) =>
		formatNumber(value, alignedMetricFormat(metric, value));
	const shown = runs.map((run, index) => ({
		id: run.id,
		name: run.spec.name,
		color: RUN_COLORS[index % RUN_COLORS.length],
		key: `run${index}` as const,
		value: valueNear(series[index] ?? [], metric, step),
	}));
	const stride = Math.max(1, Math.ceil(points.length / TABLE_ROWS));
	const isMarked = card.mark?.label && step === card.mark.step;

	return (
		<ChatCardFrame
			title={title}
			chrome={chrome}
			table={
				<ChatCardTable
					head={[t({ message: "Step" }), ...shown.map(({ name }) => name)]}
					rows={points
						.filter(
							(_, index) => index % stride === 0 || index === points.length - 1,
						)
						.map((point) => [
							formatNumber(point.step),
							...shown.map(({ key }) =>
								point[key] === undefined ? "–" : number(point[key]),
							),
						])}
				/>
			}
			note={
				<Plural
					value={runs.length}
					one="From # recorded run"
					other="From # recorded runs"
				/>
			}
			actions={
				<>
					<Button size="sm" variant="ghost" onClick={onOpen}>
						{runs.length > 1 ? (
							<Trans>Open comparison</Trans>
						) : (
							<Trans>Open run</Trans>
						)}
					</Button>
					{chrome.onQuote && (
						<Button
							size="sm"
							variant="outline"
							onClick={() =>
								chrome.onQuote?.(
									stepQuote(
										metric,
										step,
										shown.filter(({ id }) => !hidden.has(id)),
									),
								)
							}
						>
							<Trans>Ask about step {formatNumber(step)}</Trans>
						</Button>
					)}
				</>
			}
		>
			<div className="space-y-2 px-3 pt-2.5 pb-3">
				<div className="flex flex-wrap items-center gap-2">
					{metrics.length > MAX_SEGMENTS ? (
						<Select value={metric} onValueChange={setMetric}>
							<SelectTrigger
								size="sm"
								className="h-7 text-xs"
								aria-label={t({ message: "Metric" })}
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{metrics.map((key) => (
									<SelectItem key={key} value={key}>
										{metricLabel(key)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					) : (
						metrics.length > 1 && (
							<ChatCardSegments
								label={t({ message: "Metric" })}
								options={metrics.map((key) => ({
									value: key,
									label: metricLabel(key),
								}))}
								value={metric}
								onChange={setMetric}
							/>
						)
					)}
					{!!card.from_step && (
						<ChatCardSegments
							label={t({ message: "Steps" })}
							options={[
								{ value: "all", label: <Trans>All steps</Trans> },
								{
									value: "from",
									label: (
										<Trans>From step {formatNumber(card.from_step)}</Trans>
									),
								},
							]}
							value={range}
							onChange={setRange}
						/>
					)}
				</div>
				<div className="-mx-1.5 flex flex-wrap items-center gap-x-1">
					{shown.map(({ id, name, color, value }) => (
						<button
							key={id}
							type="button"
							aria-pressed={!hidden.has(id)}
							onClick={() => {
								const next = new Set(hidden);
								if (!next.delete(id)) next.add(id);
								if (next.size < runs.length) setHidden(next);
							}}
							className={cn(
								"flex h-6 min-w-0 items-center gap-1.5 rounded-md px-1.5 text-xs hover:bg-fill-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
								hidden.has(id) && "opacity-45",
							)}
						>
							<span
								aria-hidden
								className="h-0.5 w-3 shrink-0 rounded-full"
								style={{ backgroundColor: color }}
							/>
							<span className="truncate">{name}</span>
							<span className="font-medium tabular-nums">
								{value === null ? "–" : number(value)}
							</span>
						</button>
					))}
					<span className="ml-auto px-1.5 text-muted-foreground text-xs tabular-nums">
						{isMarked ? (
							<>
								{card.mark?.label}, <Trans>step {formatNumber(step)}</Trans>
							</>
						) : (
							<Trans>Step {formatNumber(step)}</Trans>
						)}
					</span>
				</div>
				<ChartContainer
					config={Object.fromEntries(
						shown.map(({ key, name, color }) => [key, { label: name, color }]),
					)}
					className="aspect-auto h-48 w-full [&_.recharts-surface]:cursor-pointer"
				>
					<LineChart
						data={points}
						accessibilityLayer
						margin={{ left: 0, right: 12, top: 8, bottom: 0 }}
						onClick={(state) => {
							const next = Number(state?.activeLabel);
							if (state?.activeLabel !== undefined && Number.isFinite(next))
								setStep(next);
						}}
					>
						<CartesianGrid vertical={false} />
						<XAxis
							dataKey="step"
							type="number"
							allowDecimals={false}
							domain={["dataMin", "dataMax"]}
							tickFormatter={(value: number) =>
								formatNumber(value, { maximumSignificantDigits: 4 })
							}
							tickLine={false}
							axisLine={false}
							tickMargin={8}
						/>
						<YAxis
							width={48}
							domain={["auto", "auto"]}
							tickFormatter={(value: number) =>
								formatNumber(value, metricFormat(metric, value))
							}
							tickLine={false}
							axisLine={false}
							tickMargin={8}
						/>
						<ChartTooltip
							content={
								<ChartTooltipContent
									labelFormatter={(_, payload) => (
										<Trans>
											Step {formatNumber(Number(payload[0]?.payload.step))}
										</Trans>
									)}
								/>
							}
						/>
						<ReferenceLine x={step} stroke="var(--muted-foreground)" />
						{shown.map(({ id, key, color }) => (
							<Line
								key={key}
								type="linear"
								dataKey={key}
								hide={hidden.has(id)}
								stroke={color}
								strokeWidth={2}
								strokeLinecap="round"
								isAnimationActive={false}
								dot={points.length <= 1}
								connectNulls
							/>
						))}
					</LineChart>
				</ChartContainer>
			</div>
		</ChatCardFrame>
	);
}
