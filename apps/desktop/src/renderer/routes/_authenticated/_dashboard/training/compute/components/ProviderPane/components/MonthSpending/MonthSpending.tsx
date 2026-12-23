import type { Costs } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Progress } from "@superset/ui/progress";

/** The money of this month against its limit, for all providers together. */
export function MonthSpending({
	costs: { spentUsd, limits },
	onSeeCosts,
	onChangeLimits,
}: {
	costs: Costs;
	onSeeCosts: () => void;
	onChangeLimits: () => void;
}) {
	const { t } = useLingui();
	const { formatCurrency } = useFormat();
	const spent = formatCurrency(spentUsd);
	const month = formatCurrency(limits.maxUsdPerMonth);
	const run = formatCurrency(limits.maxUsdPerRun);
	const isOff = limits.maxUsdPerMonth <= 0 || limits.maxUsdPerRun <= 0;
	return (
		<section className="min-w-0 space-y-1.5">
			<h3 className="text-muted-foreground text-xs">
				<Trans>Spending this month, all providers</Trans>
			</h3>
			{!isOff && (
				<Progress
					aria-label={t`Share of the monthly limit that is spent`}
					value={Math.min(100, (spentUsd / limits.maxUsdPerMonth) * 100)}
					className="h-1.5"
				/>
			)}
			<div className="flex flex-wrap items-center gap-x-3 text-[13px]">
				<p className="min-w-0 flex-1 tabular-nums">
					{isOff ? (
						<Trans>Paid runs are off until both limits are above 0.</Trans>
					) : (
						<Trans>
							{spent} of {month}, and at most {run} for one run
						</Trans>
					)}
				</p>
				<Button
					variant="link"
					size="xs"
					className="px-0 text-link"
					onClick={onSeeCosts}
				>
					<Trans>See costs</Trans>
				</Button>
				<Button
					variant="link"
					size="xs"
					className="px-0 text-link"
					onClick={onChangeLimits}
				>
					<Trans>Change limits</Trans>
				</Button>
			</div>
		</section>
	);
}
