import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { metricFormat } from "../../../../../../utils/runMetrics";

const PADDING_PERCENT = 6;

/** One dot for each seed on a scale that all setups share, so overlap is visible at a glance. */
export function SeedStrip({
	metricKey,
	values,
	target,
	domain: [low, high],
	color,
}: {
	metricKey: string;
	values: number[];
	target: number | null;
	domain: [number, number];
	color: string;
}) {
	const { t } = useLingui();
	const { formatList, formatNumber } = useFormat();
	const at = (value: number) =>
		high === low
			? "50%"
			: `${PADDING_PERCENT + ((value - low) / (high - low)) * (100 - 2 * PADDING_PERCENT)}%`;
	const list = formatList(
		values.map((value) => formatNumber(value, metricFormat(metricKey, value))),
	);
	return (
		<svg
			role="img"
			aria-label={t`Result of each seed: ${list}`}
			className="block h-4 w-full overflow-visible"
		>
			<line
				x1="0"
				x2="100%"
				y1="8"
				y2="8"
				className="stroke-border"
				strokeWidth="1"
			/>
			{target !== null && (
				<line
					x1={at(target)}
					x2={at(target)}
					y1="0"
					y2="16"
					className="stroke-muted-foreground"
					strokeDasharray="2 2"
				/>
			)}
			{values.map((value, index) => (
				<circle
					// biome-ignore lint/suspicious/noArrayIndexKey: two seeds can have the same result
					key={index}
					cx={at(value)}
					cy="8"
					r="4"
					fill={color}
					className="stroke-background"
				/>
			))}
		</svg>
	);
}
