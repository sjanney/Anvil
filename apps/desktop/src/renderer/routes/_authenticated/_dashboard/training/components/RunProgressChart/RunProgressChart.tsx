import type { RunMetricSample } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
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
import { cn } from "@superset/ui/utils";
import { useReducedMotion } from "framer-motion";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
	CartesianGrid,
	Line,
	LineChart,
	ReferenceArea,
	ReferenceDot,
	XAxis,
	YAxis,
} from "recharts";
import { AnvilMetricNumber } from "../../../components/AnvilMetricNumber";
import { RUN_COLORS, RUN_DASHES } from "../../constants";
import {
	defaultMetric,
	metricFormat,
	metricLabel,
} from "../../utils/runMetrics";
import { CurveEndPoint } from "./components/CurveEndPoint";
import { SavePictureButton } from "./components/SavePictureButton";
import { useDragZoom } from "./hooks/useDragZoom";
import { smooth } from "./utils/smooth";

interface RunProgressChartProps {
	series: { name: string; samples: RunMetricSample[] }[];
	compact?: boolean;
	/** The run still trains, so its last point is not its result. */
	live?: boolean;
}

const REDRAW_MS = 400;
/** With fewer points there is no noise to hide. */
const MIN_SMOOTH_POINTS = 10;

export function RunProgressChart({
	series,
	compact = false,
	live = false,
}: RunProgressChartProps) {
	const { formatNumber } = useFormat();
	const reducedMotion = useReducedMotion();
	const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
	const chartRef = useRef<HTMLDivElement>(null);
	const [wantsSmooth, setSmooth] = useState(false);
	const [wantsLog, setLog] = useState(false);
	const zoom = useDragZoom(!compact);
	const [selectedMetric, setSelectedMetric] = useState<string | undefined>();
	const metrics = Array.from(
		new Set(
			series.flatMap(({ samples }) =>
				samples.flatMap(({ values }) => Object.keys(values)),
			),
		),
	).sort();
	const metric =
		selectedMetric && metrics.includes(selectedMetric)
			? selectedMetric
			: defaultMetric(metrics);
	if (!metric) return null;

	const steps = new Map<number, Record<string, number>>();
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
	const curves = shown.map(({ index, samples }) => ({
		index,
		points: samples.flatMap(({ step, values }) => {
			const value = values[metric];
			return typeof value === "number" ? [{ step, value }] : [];
		}),
	}));
	const canSmooth =
		!compact && curves.some(({ points }) => points.length >= MIN_SMOOTH_POINTS);
	const isSmooth = canSmooth && wantsSmooth;
	const canLog = curves.every(({ points }) =>
		points.every(({ value }) => value > 0),
	);
	const isLog = !compact && canLog && wantsLog;
	for (const { index, points } of curves) {
		const calm = isSmooth ? smooth(points.map(({ value }) => value)) : null;
		points.forEach(({ step, value }, position) => {
			const at = steps.get(step) ?? { step };
			at[`run${index}`] = value;
			const average = calm?.[position];
			if (average !== undefined) at[`smooth${index}`] = average;
			steps.set(step, at);
		});
	}
	const points = Array.from(steps.values()).sort(
		(a, b) => (a.step ?? 0) - (b.step ?? 0),
	);
	if (!points.length) return null;
	const { range } = zoom;
	const inRange = range
		? points.filter(({ step = 0 }) => step >= range.from && step <= range.to)
		: points;
	// Another metric can have no curve in the chosen steps.
	const isZoomed = range !== null && inRange.length > 1;
	const visible = isZoomed ? inRange : points;
	const last =
		shown.length === 1 && shown[0]?.index === 0 ? points.at(-1) : undefined;
	const shortStep = (step: number) =>
		formatNumber(step, { maximumSignificantDigits: 4 });
	const shortValue = (value: number) =>
		formatNumber(value, metricFormat(metric, value));

	return (
		<section className={cn("min-w-0", !compact && "space-y-2")}>
			<div
				className={cn(
					"flex flex-wrap items-center justify-between gap-2",
					compact && "sr-only",
				)}
			>
				<div className="flex items-baseline gap-2">
					<h3 className="font-medium text-sm">
						<Trans>Progress</Trans>
					</h3>
					{!compact && last?.run0 !== undefined && (
						<AnvilMetricNumber
							key={metric}
							metric={metric}
							value={last.run0}
							className="text-muted-foreground text-sm tabular-nums"
						/>
					)}
				</div>
				{!compact && (
					<div className="ml-auto flex items-center gap-1">
						{isZoomed && (
							<Button
								type="button"
								size="sm"
								variant="ghost"
								className="text-xs"
								onClick={zoom.reset}
							>
								<Trans>Reset zoom</Trans>
							</Button>
						)}
						{canSmooth && (
							<Toggle
								size="sm"
								className="text-xs"
								pressed={isSmooth}
								onPressedChange={setSmooth}
							>
								<Trans>Smooth</Trans>
							</Toggle>
						)}
						{canLog && (
							<Toggle
								size="sm"
								className="text-xs"
								pressed={isLog}
								onPressedChange={setLog}
							>
								<Trans>Log scale</Trans>
							</Toggle>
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
					</div>
				)}
				{!compact && metrics.length > 1 ? (
					<Select value={metric} onValueChange={setSelectedMetric}>
						<SelectTrigger className="h-8 min-w-32">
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
			</div>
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
							dataKey="step"
							type="number"
							allowDecimals={false}
							domain={["dataMin", "dataMax"]}
							hide={compact}
							tickFormatter={shortStep}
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
									labelFormatter={(_, payload) => (
										<Trans>
											Step {formatNumber(Number(payload[0]?.payload.step))}
										</Trans>
									)}
								/>
							}
						/>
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
								x1={Math.max(zoom.selection.from, visible[0]?.step ?? 0)}
								x2={Math.min(zoom.selection.to, visible.at(-1)?.step ?? 0)}
								fill="var(--foreground)"
								fillOpacity={0.1}
							/>
						)}
						{last && visible.includes(last) && (
							<ReferenceDot
								x={last.step}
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
		</section>
	);
}
