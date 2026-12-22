import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { metricDirection } from "../../training/utils/bestRunByMetric";
import { isShare, metricFormat } from "../../training/utils/runMetrics";

/** How a result compares with the best earlier run of the same experiment. */
export function AnvilRunDelta({
	metric,
	previousBest,
	className,
}: {
	metric: { key: string; value: number };
	previousBest: number | null;
	className?: string;
}) {
	const { formatNumber } = useFormat();
	const direction = metricDirection(metric.key);
	if (previousBest === null || !direction) return null;
	const gain =
		direction === "lower"
			? previousBest - metric.value
			: metric.value - previousBest;
	const amount = formatNumber(Math.abs(gain), { maximumSignificantDigits: 2 });
	return (
		<span
			className={cn(
				"text-xs",
				gain > 0
					? "text-emerald-700 dark:text-emerald-400"
					: "text-muted-foreground",
				className,
			)}
		>
			{gain !== 0 && isShare(metric.key) ? (
				<Trans>
					Previous best:{" "}
					{formatNumber(previousBest, metricFormat(metric.key, previousBest))}
				</Trans>
			) : gain > 0 ? (
				<Trans>{amount} better than the previous best</Trans>
			) : gain < 0 ? (
				<Trans>{amount} short of the previous best</Trans>
			) : (
				<Trans>Same as the previous best</Trans>
			)}
		</span>
	);
}
