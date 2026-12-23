import { type Costs, spendingProblem } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import type { ReactNode } from "react";
import { paidRunMaxUsd } from "../../utils/paidRun";
import { PaidSetupNote } from "../PaidSetupNote";

/** What a paid run costs, and why it cannot start when it cannot. */
export function PaidRunFacts({
	projectName,
	placeName,
	usdPerHour,
	maxMinutes,
	command,
	costs,
	isLoading = false,
	error = null,
}: {
	projectName?: string;
	placeName: string;
	/** For the whole machine. */
	usdPerHour: number | null;
	/** Undefined until the host says how long a run may take. */
	maxMinutes: number | undefined;
	command?: ReactNode;
	costs: Costs | undefined;
	/** True while the price or the limits are on the way. */
	isLoading?: boolean;
	error?: string | null;
}) {
	const { formatCurrency, formatNumber } = useFormat();
	const maxUsd =
		usdPerHour && maxMinutes ? paidRunMaxUsd(usdPerHour, maxMinutes) : null;
	const problem =
		maxUsd !== null && costs ? spendingProblem(maxUsd, costs) : null;
	const hasNoPrice = !isLoading && (maxUsd === null || !costs);
	const price = formatCurrency(usdPerHour ?? 0);
	const facts = [
		{ key: "project", label: <Trans>Project</Trans>, value: projectName },
		{ key: "where", label: <Trans>Where</Trans>, value: placeName },
		{
			key: "limit",
			label: <Trans>Time limit</Trans>,
			value: maxMinutes
				? formatNumber(maxMinutes, {
						style: "unit",
						unit: "minute",
						unitDisplay: "long",
					})
				: null,
		},
		{
			key: "price",
			label: <Trans>Price</Trans>,
			value: usdPerHour ? (
				<Trans context="price for an hour">{price}/h</Trans>
			) : null,
		},
		{
			key: "most",
			label: <Trans>Most it can cost</Trans>,
			value:
				maxUsd === null ? null : (
					<strong className="font-semibold">{formatCurrency(maxUsd)}</strong>
				),
		},
		{
			key: "left",
			label: <Trans>Left this month</Trans>,
			value: costs
				? formatCurrency(
						Math.max(
							0,
							costs.limits.maxUsdPerMonth - costs.spentUsd - costs.reservedUsd,
						),
					)
				: null,
		},
		{ key: "command", label: <Trans>Command</Trans>, value: command },
	].filter(({ value }) => value);
	return (
		<div className="space-y-2 text-[13px]">
			<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1">
				{facts.map(({ key, label, value }) => (
					<div key={key} className="contents">
						<dt className="text-muted-foreground">{label}</dt>
						<dd className="min-w-0 break-words tabular-nums">{value}</dd>
					</div>
				))}
			</dl>
			{maxUsd !== null && <PaidSetupNote />}
			{(hasNoPrice || problem || error) && (
				<p role="alert" className="text-destructive">
					{error ??
						(problem === "no_limit" ? (
							<Trans>Paid runs are off. Set limits on Compute.</Trans>
						) : problem === "run_limit" ? (
							<Trans>This is over your limit for one run.</Trans>
						) : problem === "month_limit" ? (
							<Trans>This is over your limit for the month.</Trans>
						) : (
							<Trans>No price, so Anvil cannot limit the cost</Trans>
						))}
				</p>
			)}
		</div>
	);
}
