import type { RunMetricSample } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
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
import { Toggle } from "@superset/ui/toggle";
import { useReducedMotion } from "framer-motion";
import { type ReactNode, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
	CartesianGrid,
	Line,
	LineChart,
	ReferenceArea,
	ReferenceDot,
	ReferenceLine,
	XAxis,
	YAxis,
} from "recharts";
import { AnvilMetricNumber } from "../../../components/AnvilMetricNumber";
import { CHOICE, CHOICE_GROUP, RUN_COLORS, RUN_DASHES } from "../../constants";
import {
	defaultMetric,
	isTrainedTokens,
	metricFormat,
	metricLabel,
} from "../../utils/runMetrics";
import { PaneSection } from "../PaneSection";
import { BestPointLabel } from "./components/BestPointLabel";
import { CurveEndPoint } from "./components/CurveEndPoint";
import { SavePictureButton } from "./components/SavePictureButton";
import { useDragZoom } from "./hooks/useDragZoom";
import { chartTimeUnit } from "./utils/chartTimeUnit";
import { smooth } from "./utils/smooth";

type Axis = "step" | "time" | "tokens";

interface RunProgressChartProps {
	series: { name: string; samples: RunMetricSample[] }[];
	compact?: boolean;
	/** The run still trains, so its last point is not its result. */
	live?: boolean;
	/** The point to mark: after it, the curve only got worse. */
	best?: { series: number; metric: string; step: number };
	/** What the curve means. Follows the legend. */
	children?: ReactNode;
}

const REDRAW_MS = 400;
/** Before this share of the width, the label goes after the line. */
const EARLY = 0.3;
/** With fewer points there is no noise to hide. */
const MIN_SMOOTH_POINTS = 10;

export function RunProgressChart({
	series,
	compact = false,
	live = false,
	best,
	children,
}: RunProgressChartProps) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const reducedMotion = useReducedMotion();
	const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
	const chartRef = useRef<HTMLDivElement>(null);
	const [wantsSmooth, setSmooth] = useState(false);
	const [wantsLog, setLog] = useState(false);
	const [wantedAxis, setAxis] = useState<Axis>("step");
	const zoom = useDragZoom(!compact);
	const [selectedMetric, setSelectedMetric] = useState<string | undefined>();
	const metrics = Array.from(
		new Set(
			series.flatMap(({ samples }) =>
				samples.flatMap(({ values }) => Object.keys(values)),
			),
		),
	).sort();
	const tokensKey = metrics.find(isTrainedTokens);
	const metric =
		selectedMetric && metrics.includes(selectedMetric)
			? selectedMetric
			: defaultMetric(metrics);
	if (!metric) return null;

	const places = new Map<number, Record<string, number>>();
	const config = Object.fromEntries(
		series.map(({ name }, index) => [
			`run${index}`,
			{ label: name, color: RUN_COLORS[index % RUN_COLORS.length] },
		]),
	);
	const shown = series
		.map((entry, index) => ({ ...entry, index }))
		.filter(({ samples }) =>
			samples.some(({ values }) => typeof values[metric] === "number"),
		);
	const byStep = shown.map(({ index, samples }) => ({
		index,
		points: samples.flatMap(({ step, seconds, values }) => {
			const value = values[metric];
			const tokens = tokensKey === undefined ? undefined : values[tokensKey];
			return typeof value === "number"
				? [{ step, seconds, tokens, value, x: step }]
				: [];
		}),
	}));
	// The newest steps of a live run have no time until the next check.
	const byTime = byStep.map(({ index, points }) => ({
		index,
		points: points.flatMap((point) =>
			point.seconds === undefined ? [] : [{ ...point, x: point.seconds }],
		),
	}));
	const byTokens = byStep.map(({ index, points }) => ({
		index,
		points: points.flatMap((point) =>
			point.tokens === undefined ? [] : [{ ...point, x: point.tokens }],
		),
	}));
	const canDraw = (curves: typeof byStep) =>
		!compact &&
		curves.length > 0 &&
		curves.every(({ points }) => points.length > 1);
	const canTime = canDraw(byTime);
	const canTokens = canDraw(byTokens) && metric !== tokensKey;
	const isTime = canTime && wantedAxis === "time";
	const isTokens = canTokens && wantedAxis === "tokens";
	const curves = isTime ? byTime : isTokens ? byTokens : byStep;
	const chooseAxis = (axis: Axis) => (pressed: boolean) => {
		// The chosen range has the other unit.
		zoom.reset();
		setAxis(pressed ? axis : "step");
	};
	const canSmooth =
		!compact && curves.some(({ points }) => points.length >= MIN_SMOOTH_POINTS);
	const isSmooth = canSmooth && wantsSmooth;
	const canLog = curves.every(({ points }) =>
		points.every(({ value }) => value > 0),
	);
	const isLog = !compact && canLog && wantsLog;
	for (const { index, points } of curves) {
		const calm = isSmooth ? smooth(points.map(({ value }) => value)) : null;
		points.forEach(({ step, x, value }, position) => {
			const at = places.get(x) ?? { x, step };
			at[`run${index}`] = value;
			const average = calm?.[position];
			if (average !== undefined) at[`smooth${index}`] = average;
			places.set(x, at);
		});
	}
	const points = Array.from(places.values()).sort(
		(a, b) => (a.x ?? 0) - (b.x ?? 0),
	);
	if (!points.length) return null;
	const { range } = zoom;
	const inRange = range
		? points.filter(({ x = 0 }) => x >= range.from && x <= range.to)
		: points;
	// Another metric can have no curve in the chosen steps.
	const isZoomed = range !== null && inRange.length > 1;
	const visible = isZoomed ? inRange : points;
	const last =
		shown.length === 1 && shown[0]?.index === 0 ? points.at(-1) : undefined;
	const shortStep = (step: number) =>
		formatNumber(step, { maximumSignificantDigits: 4 });
	const shortCount = (count: number) =>
		formatNumber(count, { notation: "compact", maximumSignificantDigits: 3 });
	const timeUnit = chartTimeUnit(points.at(-1)?.x ?? 0);
	const shortTime = (seconds: number) =>
		formatNumber(seconds / timeUnit.seconds, {
			style: "unit",
			unit: timeUnit.unit,
			maximumFractionDigits: 1,
		});
	const shortValue = (value: number) =>
		formatNumber(value, metricFormat(metric, value));

	const first = visible[0]?.x ?? 0;
	const end = visible.at(-1)?.x ?? 0;
	const marked =
		!compact && best?.metric === metric
			? curves
					.find(({ index }) => index === best.series)
					?.points.find(
						({ step, x }) => step === best.step && x >= first && x <= end,
					)
			: undefined;

	const chart = (
		<>
			<div ref={chartRef} className="relative">
				<ChartContainer
					config={config}
					className={
						compact
							? "aspect-auto h-16 w-full"
							: "aspect-auto h-64 w-full cursor-crosshair select-none"
					}
				>
					<LineChart
						data={visible}
						{...zoom.handlers}
						accessibilityLayer
						margin={
							compact
								? { left: 4, right: 8, top: 8, bottom: 8 }
								: { left: 0, right: 12, top: 8, bottom: 0 }
						}
					>
						{!compact && <CartesianGrid vertical={false} />}
						<XAxis
							dataKey="x"
							type="number"
							allowDecimals={isTime}
							domain={["dataMin", "dataMax"]}
							hide={compact}
							tickFormatter={
								isTime ? shortTime : isTokens ? shortCount : shortStep
							}
							tickLine={false}
							axisLine={false}
							tickMargin={8}
						/>
						<YAxis
							hide={compact}
							width={52}
							scale={isLog ? "log" : "auto"}
							domain={isLog ? ["dataMin", "dataMax"] : ["auto", "auto"]}
							tickFormatter={shortValue}
							tickLine={false}
							axisLine={false}
							tickMargin={8}
						/>
						<ChartTooltip
							content={
								<ChartTooltipContent
									labelFormatter={(_, payload) => {
										const { x, step } = payload[0]?.payload ?? {};
										// Two runs are at different steps at the same time.
										if (isTime && payload.length > 1)
											return shortTime(Number(x));
										const tokens = isTokens && (
											<Trans>{shortCount(Number(x))} tokens</Trans>
										);
										if (tokens && payload.length > 1) return tokens;
										return (
											<>
												<Trans>Step {formatNumber(Number(step))}</Trans>
												{isTime && ` · ${shortTime(Number(x))}`}
												{tokens && <> · {tokens}</>}
											</>
										);
									}}
								/>
							}
						/>
						{marked && (
							<ReferenceArea
								x1={marked.x}
								x2={end}
								fill="var(--warning)"
								fillOpacity={0.09}
							/>
						)}
						{marked && (
							<ReferenceLine
								x={marked.x}
								stroke="var(--muted-foreground)"
								strokeDasharray="3 3"
								label={
									<BestPointLabel
										isEarly={marked.x - first < (end - first) * EARLY}
										value={t`Best: ${shortValue(marked.value)}`}
										step={t`Step ${formatNumber(marked.step)}`}
									/>
								}
							/>
						)}
						{shown.map(({ index, ...entry }) => (
							<Line
								key={`${entry.name}-${index}`}
								type="linear"
								dataKey={`run${index}`}
								stroke={RUN_COLORS[index % RUN_COLORS.length]}
								strokeWidth={isSmooth ? 1 : 2}
								strokeOpacity={isSmooth ? 0.3 : 1}
								strokeDasharray={
									isSmooth ? undefined : RUN_DASHES[index % RUN_DASHES.length]
								}
								isAnimationActive={!reducedMotion}
								animationDuration={REDRAW_MS}
								animationEasing="ease-out"
								dot={entry.samples.length <= 1}
								connectNulls
							/>
						))}
						{isSmooth &&
							shown.map(({ index, name }) => (
								<Line
									key={`smooth-${name}-${index}`}
									type="linear"
									dataKey={`smooth${index}`}
									stroke={RUN_COLORS[index % RUN_COLORS.length]}
									strokeWidth={2}
									strokeDasharray={RUN_DASHES[index % RUN_DASHES.length]}
									isAnimationActive={false}
									// The tooltip shows only what the run measured.
									tooltipType="none"
									dot={false}
									activeDot={false}
									connectNulls
								/>
							))}
						{zoom.selection && (
							<ReferenceArea
								x1={Math.max(zoom.selection.from, visible[0]?.x ?? 0)}
								x2={Math.min(zoom.selection.to, visible.at(-1)?.x ?? 0)}
								fill="var(--foreground)"
								fillOpacity={0.1}
							/>
						)}
						{marked && (
							<ReferenceDot
								x={marked.x}
								y={marked.value}
								r={5}
								fill="var(--highlight)"
								stroke="var(--background)"
								strokeWidth={2}
							/>
						)}
						{last && visible.includes(last) && (
							<ReferenceDot
								x={last.x}
								y={last.run0}
								shape={({ cx, cy }: { cx: number; cy: number }) => (
									<g>
										{overlay &&
											createPortal(
												<CurveEndPoint
													x={cx}
													y={cy}
													color={RUN_COLORS[0]}
													live={live}
												/>,
												overlay,
											)}
									</g>
								)}
							/>
						)}
					</LineChart>
				</ChartContainer>
				<div
					ref={setOverlay}
					className="pointer-events-none absolute inset-0"
				/>
			</div>
			{!compact && shown.length > 1 && (
				<ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
					{shown.map(({ index, ...entry }) => (
						<li
							key={`${entry.name}-${index}`}
							className="inline-flex items-center gap-1.5"
						>
							<svg aria-hidden="true" className="h-2 w-6 shrink-0">
								<line
									x1="0"
									y1="4"
									x2="100%"
									y2="4"
									strokeWidth={2}
									stroke={RUN_COLORS[index % RUN_COLORS.length]}
									strokeDasharray={RUN_DASHES[index % RUN_DASHES.length]}
								/>
							</svg>
							{entry.name}
						</li>
					))}
				</ul>
			)}
		</>
	);
	if (compact)
		return (
			<section className="min-w-0">
				<h3 className="sr-only">
					<Trans>Progress</Trans>
				</h3>
				{chart}
			</section>
		);
	return (
		<PaneSection
			framed
			title={<Trans>Progress</Trans>}
			note={
				last?.run0 !== undefined && (
					<AnvilMetricNumber
						key={metric}
						metric={metric}
						value={last.run0}
						className="text-[13px] text-muted-foreground tabular-nums"
					/>
				)
			}
			actions={
				<>
					{isZoomed && (
						<Button
							type="button"
							size="xs"
							variant="ghost"
							onClick={zoom.reset}
						>
							<Trans>Reset zoom</Trans>
						</Button>
					)}
					{(canTime || canTokens || canSmooth || canLog) && (
						<div className={CHOICE_GROUP}>
							{canTime && (
								<Toggle
									className={CHOICE}
									pressed={isTime}
									onPressedChange={chooseAxis("time")}
								>
									<Trans>By time</Trans>
								</Toggle>
							)}
							{canTokens && (
								<Toggle
									className={CHOICE}
									pressed={isTokens}
									onPressedChange={chooseAxis("tokens")}
								>
									<Trans>By tokens</Trans>
								</Toggle>
							)}
							{canSmooth && (
								<Toggle
									className={CHOICE}
									pressed={isSmooth}
									onPressedChange={setSmooth}
								>
									<Trans>Smooth</Trans>
								</Toggle>
							)}
							{canLog && (
								<Toggle
									className={CHOICE}
									pressed={isLog}
									onPressedChange={setLog}
								>
									<Trans>Log scale</Trans>
								</Toggle>
							)}
						</div>
					)}
					{metrics.length > 1 ? (
						<Select value={metric} onValueChange={setSelectedMetric}>
							<SelectTrigger
								size="sm"
								className="min-w-28 text-xs data-[size=sm]:h-6"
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
						<span className="text-muted-foreground text-xs">
							{metricLabel(metric)}
						</span>
					)}
					<SavePictureButton
						title={metricLabel(metric)}
						legend={shown.map(({ name, index }) => ({
							name,
							color: RUN_COLORS[index % RUN_COLORS.length] ?? "",
							dash: RUN_DASHES[index % RUN_DASHES.length],
						}))}
						findChart={() =>
							chartRef.current?.querySelector<SVGSVGElement>(
								"svg.recharts-surface",
							)
						}
					/>
				</>
			}
		>
			<div className="space-y-2">
				{chart}
				{children}
			</div>
		</PaneSection>
	);
}
