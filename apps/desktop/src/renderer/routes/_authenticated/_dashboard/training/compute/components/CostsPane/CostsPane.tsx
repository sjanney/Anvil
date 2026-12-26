import type { Costs } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import type { ReactNode } from "react";
import { PaneSummary } from "../../../components/PaneSummary";
import { ComputePane } from "../ComputePane";
import { ChargeTable } from "./components/ChargeTable";
import { CostByDay } from "./components/CostByDay";

/** What rented GPUs cost this month, against the limit. */
export function CostsPane({
	costs,
	error,
	projectNames,
	now,
	onChangeLimits,
	back,
}: {
	costs: Costs | undefined;
	error: unknown;
	projectNames: ReadonlyMap<string, string>;
	now: number;
	onChangeLimits: () => void;
	back?: ReactNode;
}) {
	const { formatCurrency, formatDate } = useFormat();
	const actions = (
		<Button size="xs" variant="outline" onClick={onChangeLimits}>
			<Trans>Change limits</Trans>
		</Button>
	);
	if (!costs)
		return (
			<ComputePane back={back} title={<Trans>Costs</Trans>} actions={actions}>
				{error ? (
					<p role="alert" className="text-[13px] text-muted-foreground">
						{errorMessage(error)}
					</p>
				) : (
					<Skeleton className="h-40 w-full" />
				)}
			</ComputePane>
		);
	const { monthStart, spentUsd, reservedUsd, limits, charges } = costs;
	const month = formatDate(monthStart, { month: "long" });
	const spent = formatCurrency(spentUsd);
	const limit = formatCurrency(limits.maxUsdPerMonth);
	const atMost = formatCurrency(spentUsd + reservedUsd);
	const left = formatCurrency(
		Math.max(0, limits.maxUsdPerMonth - spentUsd - reservedUsd),
	);
	const isOff = limits.maxUsdPerMonth <= 0 || limits.maxUsdPerRun <= 0;
	return (
		<ComputePane back={back} title={<Trans>Costs</Trans>} actions={actions}>
			<PaneSummary
				title={
					isOff ? (
						<Trans>
							Paid runs are off. {spent} spent in {month}.
						</Trans>
					) : (
						<Trans>
							Training has cost {spent} of your {limit} limit for {month}
						</Trans>
					)
				}
			>
				{reservedUsd > 0 && (
					<>
						<Trans>
							If every paid run that waits or trains now uses its full time
							limit, that rises to {atMost}.
						</Trans>{" "}
					</>
				)}
				{!isOff && (
					<>
						<Trans>{left} is left for new runs.</Trans>{" "}
					</>
				)}
				<Trans>
					A cost is an estimate until the bill of the provider confirms it.
				</Trans>
			</PaneSummary>
			{charges.length > 0 && (
				<CostByDay
					charges={charges}
					monthStart={monthStart}
					now={now}
					projectNames={projectNames}
				/>
			)}
			<ChargeTable charges={charges} projectNames={projectNames} now={now} />
		</ComputePane>
	);
}
