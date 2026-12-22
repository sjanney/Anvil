import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
} from "@superset/ui/chart";
import { Slider } from "@superset/ui/slider";
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import {
	countLonger,
	type TokenLengths,
	tokenBins,
} from "../../../../utils/tokenBins";

const AXIS_WIDTH = 40;

export function LengthChart({
	lengths,
	total,
	cutoff,
	onCutoffChange,
}: {
	lengths: TokenLengths;
	total: number;
	cutoff: number;
	onCutoffChange: (cutoff: number) => void;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const { bins, width } = tokenBins(lengths);
	const end = bins.length * width;
	const long = countLonger(lengths, cutoff);
	return (
		<div className="space-y-2 px-3 pb-3">
			<p aria-live="polite">
				<Trans>
					{formatNumber(long)} of {formatNumber(total)} examples are longer than{" "}
					{formatNumber(cutoff)} tokens.
				</Trans>
			</p>
			<ChartContainer
				config={{
					count: { label: t({ message: "Examples" }), color: "var(--link)" },
				}}
				className="aspect-auto h-40 w-full"
			>
				<BarChart
					data={bins}
					accessibilityLayer
					margin={{ left: 0, right: 0, top: 8, bottom: 0 }}
				>
					<CartesianGrid vertical={false} />
					<XAxis
						dataKey="to"
						tickFormatter={(value: number) => formatNumber(value)}
						tickLine={false}
						axisLine={false}
						tickMargin={8}
						minTickGap={24}
					/>
					<YAxis
						width={AXIS_WIDTH}
						allowDecimals={false}
						tickFormatter={(value: number) => formatNumber(value)}
						tickLine={false}
						axisLine={false}
						tickMargin={8}
					/>
					<ChartTooltip
						cursor={false}
						content={
							<ChartTooltipContent
								labelFormatter={(_, payload) => {
									const bin = payload[0]?.payload as
										| (typeof bins)[number]
										| undefined;
									return (
										bin && (
											<Trans>
												{formatNumber(bin.from)}–{formatNumber(bin.to)} tokens
											</Trans>
										)
									);
								}}
							/>
						}
					/>
					<Bar
						dataKey="count"
						maxBarSize={24}
						radius={[4, 4, 0, 0]}
						isAnimationActive={false}
					>
						{bins.map(({ from, to }) => (
							<Cell
								key={to}
								fill={from > cutoff ? "var(--warning)" : "var(--link)"}
							/>
						))}
					</Bar>
				</BarChart>
			</ChartContainer>
			<div style={{ paddingLeft: AXIS_WIDTH }}>
				<Slider
					aria-label={t({ message: "Longest example in tokens" })}
					min={width}
					max={Math.max(end, cutoff)}
					step={width}
					value={[cutoff]}
					onValueChange={([value]) => {
						if (value !== undefined) onCutoffChange(value);
					}}
				/>
			</div>
			<p className="text-muted-foreground text-xs">
				<Trans>
					Lengths are estimates. The tokenizer of your model can count
					differently.
				</Trans>
			</p>
		</div>
	);
}
