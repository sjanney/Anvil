import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@superset/ui/chart";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import { PANE_SURFACE, RUN_COLORS } from "../../../constants";
import type { Processor } from "../../utils/processors";
import { type UsagePoint, usagePoints } from "../../utils/usagePoints";

const TICKS = [0, 50, 100];

/** The load and the memory of one GPU, both as a share of what it has. */
export function UsageChart({
	name,
	title,
	samples,
	from,
	to,
	current,
	className,
}: {
	name: string;
	/** Shown before the legend when more than one chart is on the page. */
	title?: ReactNode;
	samples: Parameters<typeof usagePoints>[0];
	from: number;
	to: number;
	/** What the legend shows, so it agrees with the rest of the page. */
	current: Pick<Processor, "utilization" | "usedBytes" | "totalBytes">;
	className?: string;
}) {
	const { t } = useLingui();
	const { formatCompactRelativeTime, formatNumber } = useFormat();
	const formatBytes = useFormatBytes();
	const { totalBytes } = current;
	const points = usagePoints(samples, totalBytes);
	const percent = (value: number) =>
		formatNumber(value / 100, { style: "percent", maximumFractionDigits: 0 });
	const read = {
		usage: ({ usage }: UsagePoint) => (usage === null ? "—" : percent(usage)),
		memory: ({ memory }: UsagePoint) =>
			memory === null || totalBytes === null
				? "—"
				: formatBytes((memory / 100) * totalBytes),
	};
	const series = [
		{
			key: "usage",
			label: t`Usage`,
			color: RUN_COLORS[0],
			now: current.utilization === null ? "—" : percent(current.utilization),
		},
		{
			key: "memory",
			label: t`Memory`,
			color: RUN_COLORS[1],
			now: current.usedBytes === null ? "—" : formatBytes(current.usedBytes),
		},
	] as const;

	return (
		<figure className={cn(PANE_SURFACE, "min-w-0 space-y-2 px-3 py-2.5")}>
			<figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
				{title}
				{series.map(({ key, label, color, now }) => (
					<span key={key} className="flex items-center gap-1.5">
						<span
							aria-hidden
							className="size-2 rounded-[2px]"
							style={{ backgroundColor: color }}
						/>
						<span className="text-muted-foreground">{label}</span>
						<span className="tabular-nums">{now}</span>
					</span>
				))}
			</figcaption>
			{points.length === 0 ? (
				<p
					className={cn(
						"grid h-40 place-items-center text-[13px] text-muted-foreground",
						className,
					)}
				>
					<Trans>No readings in this time.</Trans>
				</p>
			) : (
				<ChartContainer
					role="img"
					aria-label={t`Usage and memory of ${name}`}
					config={Object.fromEntries(
						series.map(({ key, label, color }) => [key, { label, color }]),
					)}
					className={cn("aspect-auto h-40 w-full", className)}
				>
					<LineChart
						data={points}
						margin={{ left: 0, right: 6, top: 6, bottom: 0 }}
					>
						<CartesianGrid vertical={false} />
						<XAxis
							dataKey="at"
							type="number"
							domain={[from, to]}
							allowDataOverflow
							ticks={[from, (from + to) / 2, to]}
							interval="preserveStartEnd"
							tickFormatter={(at: number) => formatCompactRelativeTime(at, to)}
							tickLine={false}
							axisLine={false}
							tickMargin={8}
						/>
						<YAxis
							width={40}
							domain={[0, 100]}
							ticks={TICKS}
							tickFormatter={percent}
							tickLine={false}
							axisLine={false}
						/>
						<ChartTooltip
							isAnimationActive={false}
							content={
								<ChartTooltipContent
									labelFormatter={(_, payload) =>
										formatCompactRelativeTime(
											Number(payload[0]?.payload.at),
											to,
										)
									}
									formatter={(_value, key, item) => {
										const entry = series.find((one) => one.key === key);
										return entry ? (
											<span className="flex w-full items-center gap-1.5">
												<span
													aria-hidden
													className="size-2 rounded-[2px]"
													style={{ backgroundColor: entry.color }}
												/>
												<span className="text-muted-foreground">
													{entry.label}
												</span>
												<span className="ml-auto pl-3 tabular-nums">
													{read[entry.key](item.payload)}
												</span>
											</span>
										) : null;
									}}
								/>
							}
						/>
						{series.map(({ key, color }) => (
							<Line
								key={key}
								type="linear"
								dataKey={key}
								stroke={color}
								strokeWidth={2}
								strokeLinejoin="round"
								dot={points.length === 1}
								isAnimationActive={false}
							/>
						))}
					</LineChart>
				</ChartContainer>
			)}
		</figure>
	);
}
