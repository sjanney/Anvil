import type { RunMetricSample } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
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
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { defaultMetric, metricLabel } from "../../utils/runMetrics";

interface RunProgressChartProps {
	series: { name: string; samples: RunMetricSample[] }[];
	compact?: boolean;
}

const COLORS = [
	"var(--link)",
	"var(--chart-2)",
	"var(--chart-3)",
	"var(--chart-4)",
	"var(--chart-5)",
];

export function RunProgressChart({
	series,
	compact = false,
}: RunProgressChartProps) {
	const { formatNumber } = useFormat();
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
			{ label: name, color: COLORS[index % COLORS.length] },
		]),
	);
	for (const [index, { samples }] of series.entries()) {
		for (const { step, values } of samples) {
			const value = values[metric];
			if (typeof value !== "number") continue;
			const at = steps.get(step) ?? { step };
			at[`run${index}`] = value;
			steps.set(step, at);
		}
	}
	const points = Array.from(steps.values()).sort(
		(a, b) => (a.step ?? 0) - (b.step ?? 0),
	);
	if (!points.length) return null;
	const shortNumber = (value: number) =>
		formatNumber(value, { maximumSignificantDigits: 4 });

	return (
		<section
			className={cn(
				"min-w-0",
				!compact && "space-y-2 rounded-xl border border-border bg-card p-3",
			)}
		>
			<div
				className={cn(
					"flex flex-wrap items-center justify-between gap-2",
					compact && "sr-only",
				)}
			>
				<h3 className="font-medium text-sm">
					<Trans>Progress</Trans>
				</h3>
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
			<ChartContainer
				config={config}
				className={
					compact ? "aspect-auto h-16 w-full" : "aspect-auto h-52 w-full"
				}
			>
				<LineChart
					data={points}
					accessibilityLayer
					margin={
						compact
							? { left: 2, right: 2, top: 4, bottom: 4 }
							: { left: 4, right: 12, top: 8 }
					}
				>
					{!compact && <CartesianGrid vertical={false} />}
					<XAxis
						dataKey="step"
						type="number"
						domain={["dataMin", "dataMax"]}
						hide={compact}
						tickFormatter={shortNumber}
					/>
					<YAxis
						hide={compact}
						width={60}
						domain={["auto", "auto"]}
						tickFormatter={shortNumber}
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
					{series.map((entry, index) => (
						<Line
							key={`${entry.name}-${index}`}
							type="linear"
							dataKey={`run${index}`}
							stroke={COLORS[index % COLORS.length]}
							strokeWidth={2}
							isAnimationActive={false}
							dot={entry.samples.length <= 1}
							connectNulls
						/>
					))}
				</LineChart>
			</ChartContainer>
			{series.length > 1 && (
				<ul className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
					{series.map((entry, index) => (
						<li
							key={`${entry.name}-${index}`}
							className="inline-flex items-center gap-1.5"
						>
							<span
								aria-hidden
								className="size-2 rounded-full"
								style={{ backgroundColor: COLORS[index % COLORS.length] }}
							/>
							{entry.name}
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
