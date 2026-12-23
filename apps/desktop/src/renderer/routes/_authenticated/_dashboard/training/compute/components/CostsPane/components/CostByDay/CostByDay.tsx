import type { Charge } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@superset/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { PROVIDER_NAMES } from "../../../../../../utils/providerNames";
import { RUN_COLORS } from "../../../../../constants";
import { type CostGroup, costByDay, OTHER_SERIES } from "../../utils/costByDay";

const ITEM =
	"h-5 border-0 px-2 font-normal text-muted-foreground text-xs first:rounded-[5px] last:rounded-[5px] data-[state=on]:bg-fill-selected data-[state=on]:text-foreground";

/** What the runs cost on each day of the month. */
export function CostByDay({
	charges,
	monthStart,
	now,
	projectNames,
}: {
	charges: Charge[];
	monthStart: number;
	now: number;
	projectNames: ReadonlyMap<string, string>;
}) {
	const { t } = useLingui();
	const { formatCurrency, formatDate } = useFormat();
	const [group, setGroup] = useState<CostGroup>("starter");
	const { days, series } = costByDay(charges, { monthStart, now, group });
	const nameOf = (key: string) =>
		key === OTHER_SERIES
			? t`Other`
			: group === "starter"
				? key === "agent"
					? t`Agents`
					: t({ message: "You", context: "who started a run" })
				: group === "provider"
					? (PROVIDER_NAMES[key as keyof typeof PROVIDER_NAMES] ?? key)
					: (projectNames.get(key) ?? t`Removed project`);
	const groups: { value: CostGroup; label: string }[] = [
		{ value: "starter", label: t`Who started it` },
		{ value: "project", label: t`Project` },
		{ value: "provider", label: t`Provider` },
	];
	const colored = series.map((one, index) => ({
		...one,
		name: nameOf(one.key),
		color: RUN_COLORS[index % RUN_COLORS.length],
		dataKey: `values.${one.key}`,
	}));
	const day = (at: number) => formatDate(at, { day: "numeric" });

	return (
		<section className="min-w-0 space-y-2">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="text-muted-foreground text-xs">
					<Trans>Cost by day</Trans>
				</h3>
				<ToggleGroup
					type="single"
					aria-label={t`Split the cost by`}
					value={group}
					onValueChange={(next) => {
						const found = groups.find(({ value }) => value === next);
						if (found) setGroup(found.value);
					}}
					className="h-6 shrink-0 border border-border p-px"
				>
					{groups.map(({ value, label }) => (
						<ToggleGroupItem key={value} value={value} className={ITEM}>
							{label}
						</ToggleGroupItem>
					))}
				</ToggleGroup>
			</div>
			<ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
				{colored.map(({ key, name, color, usd }) => (
					<li key={key} className="flex items-center gap-1.5">
						<span
							aria-hidden
							className="size-2 rounded-[2px]"
							style={{ backgroundColor: color }}
						/>
						<span className="text-muted-foreground">{name}</span>
						<span className="tabular-nums">{formatCurrency(usd)}</span>
					</li>
				))}
			</ul>
			<ChartContainer
				role="img"
				aria-label={t`Cost of each day this month`}
				config={Object.fromEntries(
					colored.map(({ key, name, color }) => [key, { label: name, color }]),
				)}
				className="aspect-auto h-36 w-full"
			>
				<BarChart data={days} margin={{ left: 0, right: 0, top: 6, bottom: 0 }}>
					<CartesianGrid vertical={false} />
					<XAxis
						dataKey="at"
						tickFormatter={day}
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						minTickGap={4}
					/>
					<YAxis
						width={48}
						tickFormatter={(value: number) => formatCurrency(value)}
						tickLine={false}
						axisLine={false}
						tickCount={3}
					/>
					<ChartTooltip
						isAnimationActive={false}
						content={
							<ChartTooltipContent
								labelFormatter={(_, payload) =>
									formatDate(Number(payload[0]?.payload.at))
								}
								formatter={(value, _key, item) => {
									const entry = colored.find(
										(one) => one.dataKey === item.dataKey,
									);
									return entry ? (
										<span className="flex w-full items-center gap-1.5">
											<span
												aria-hidden
												className="size-2 rounded-[2px]"
												style={{ backgroundColor: entry.color }}
											/>
											<span className="text-muted-foreground">
												{entry.name}
											</span>
											<span className="ml-auto pl-3 tabular-nums">
												{formatCurrency(Number(value))}
											</span>
										</span>
									) : null;
								}}
							/>
						}
					/>
					{colored.map(({ key, color, dataKey }) => (
						<Bar
							key={key}
							dataKey={dataKey}
							stackId="cost"
							fill={color}
							maxBarSize={24}
							isAnimationActive={false}
						/>
					))}
				</BarChart>
			</ChartContainer>
		</section>
	);
}
