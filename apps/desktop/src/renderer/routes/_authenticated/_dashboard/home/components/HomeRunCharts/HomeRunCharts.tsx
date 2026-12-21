import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@superset/ui/chart";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { RunProgressChart } from "../../../training/components/RunProgressChart";
import type { TrainingRunRow } from "../../../training/components/TrainingRunsView/types";
import type { RunRecord } from "../../../training/types";

export function HomeRunCharts({
	runs,
	run,
	now,
}: {
	runs: TrainingRunRow[];
	run: RunRecord | null;
	now: Date;
}) {
	const { t } = useLingui();
	const { formatDateTime, formatNumber } = useFormat();
	const days = Array.from(
		{ length: 8 },
		(_, index) =>
			new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + index),
	);
	const durations = runs
		.filter(
			({ startedAt, finishedAt }) =>
				startedAt !== null && finishedAt !== null && finishedAt > startedAt,
		)
		.slice(0, 6)
		.reverse()
		.map((entry) => ({
			name: entry.spec.name,
			seconds: ((entry.finishedAt ?? 0) - (entry.startedAt ?? 0)) / 1000,
		}));
	const secondsLabel = (value: number) =>
		formatNumber(value, {
			style: "unit",
			unit: "second",
			unitDisplay: "narrow",
			maximumFractionDigits: 1,
		});
	const counts = days.slice(0, 7).map((day, index) => ({
		day: formatDateTime(day, { weekday: "short" }),
		runs: runs.filter(
			({ createdAt }) =>
				createdAt >= day.getTime() && createdAt < days[index + 1].getTime(),
		).length,
	}));
	return (
		<div className="grid min-w-0 flex-1 gap-4 @min-[620px]:grid-cols-2 [&>section]:h-full">
			<section className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-4">
				<div className="flex flex-wrap items-baseline justify-between gap-2">
					<h2 className="font-medium">
						<Trans>Run history</Trans>
					</h2>
					<p className="text-muted-foreground text-xs">
						<Trans>Last 7 days</Trans>
					</p>
				</div>
				<ChartContainer
					config={{
						runs: { label: t`Training runs`, color: "var(--anvil-ink-blue)" },
					}}
					className="aspect-auto h-52 w-full"
				>
					<BarChart
						data={counts}
						accessibilityLayer
						margin={{ top: 8, left: 0, right: 8 }}
					>
						<CartesianGrid vertical={false} />
						<XAxis dataKey="day" tickLine={false} axisLine={false} />
						<YAxis
							allowDecimals={false}
							width={34}
							tickFormatter={(value) => formatNumber(value)}
						/>
						<ChartTooltip content={<ChartTooltipContent />} />
						<Bar
							dataKey="runs"
							fill="var(--color-runs)"
							radius={[4, 4, 0, 0]}
							maxBarSize={28}
							isAnimationActive={false}
						/>
					</BarChart>
				</ChartContainer>
			</section>
			{run?.progress && run.progress.samples.length > 1 ? (
				<RunProgressChart
					series={[{ name: run.spec.name, samples: run.progress.samples }]}
				/>
			) : (
				<section className="min-w-0 space-y-2 rounded-xl border border-border bg-card p-4">
					<h2 className="font-medium">
						<Trans>Duration</Trans>
					</h2>
					{durations.length > 0 ? (
						<ChartContainer
							config={{
								seconds: { label: t`Duration`, color: "var(--chart-2)" },
							}}
							className="aspect-auto h-52 w-full"
						>
							<BarChart
								data={durations}
								accessibilityLayer
								margin={{ top: 8, left: 0, right: 8 }}
							>
								<CartesianGrid vertical={false} />
								<XAxis dataKey="name" hide />
								<YAxis width={52} tickFormatter={secondsLabel} />
								<ChartTooltip
									formatter={(value) => secondsLabel(Number(value))}
								/>
								<Bar
									dataKey="seconds"
									fill="var(--color-seconds)"
									radius={[4, 4, 0, 0]}
									maxBarSize={28}
									isAnimationActive={false}
								/>
							</BarChart>
						</ChartContainer>
					) : (
						<div className="grid h-52 place-items-center text-muted-foreground text-sm">
							<Trans>No runs yet</Trans>
						</div>
					)}
				</section>
			)}
		</div>
	);
}
