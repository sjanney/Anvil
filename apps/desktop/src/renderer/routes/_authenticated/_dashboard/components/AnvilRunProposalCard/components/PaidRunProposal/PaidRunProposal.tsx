import { type Costs, maxRunUsd, spendingProblem } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { LuCloud } from "react-icons/lu";

/** A run on a rented GPU that an agent asks for. Nothing starts until a person approves. */
export function PaidRunProposal({
	name,
	projectName,
	placeName,
	usdPerHour,
	maxMinutes,
	command,
	costs,
	isResolving,
	error,
	onApprove,
	onDecline,
}: {
	name: string;
	projectName?: string;
	placeName: string;
	usdPerHour: number | null;
	/** Undefined until the host says how long a run may take. */
	maxMinutes: number | undefined;
	command: string;
	costs: Costs | undefined;
	isResolving: boolean;
	error: string | null;
	onApprove: () => void;
	onDecline: () => void;
}) {
	const { formatCurrency, formatNumber } = useFormat();
	const maxUsd =
		usdPerHour && maxMinutes ? maxRunUsd(usdPerHour, maxMinutes) : null;
	const problem =
		maxUsd !== null && costs ? spendingProblem(maxUsd, costs) : null;
	const price = formatCurrency(usdPerHour ?? 0);
	const most = formatCurrency(maxUsd ?? 0);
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
					<strong className="font-semibold">{most}</strong>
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
		{
			key: "command",
			label: <Trans>Command</Trans>,
			value: (
				<span className="select-text break-all font-mono text-xs">
					{command}
				</span>
			),
		},
	].filter(({ value }) => value);
	return (
		<section
			aria-label={name}
			className="min-w-0 rounded-lg border border-border bg-card text-[13px]"
		>
			<header className="flex items-center gap-2 border-border border-b px-3 py-2">
				<LuCloud
					aria-hidden
					className="size-3.5 shrink-0 text-muted-foreground"
				/>
				<h3 className="min-w-0 flex-1 truncate font-medium" title={name}>
					{name}
				</h3>
				<span className="shrink-0 text-muted-foreground text-xs">
					<Trans>Paid run</Trans>
				</span>
			</header>
			<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 px-3 py-2.5">
				{facts.map(({ key, label, value }) => (
					<div key={key} className="contents">
						<dt className="text-muted-foreground">{label}</dt>
						<dd className="min-w-0 break-words tabular-nums">{value}</dd>
					</div>
				))}
			</dl>
			{(maxUsd === null || problem || error) && (
				<p role="alert" className="px-3 pb-2 text-destructive">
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
			<footer className="flex flex-wrap items-center justify-end gap-2 border-border border-t px-3 py-2">
				<p className="mr-auto text-muted-foreground text-xs">
					<Trans>Nothing starts until you approve.</Trans>
				</p>
				<Button
					type="button"
					variant="outline"
					size="sm"
					disabled={isResolving}
					onClick={onDecline}
				>
					<Trans>Decline</Trans>
				</Button>
				<Button
					type="button"
					size="sm"
					disabled={isResolving || maxUsd === null || !!problem}
					onClick={onApprove}
				>
					{maxUsd === null ? (
						<Trans>Approve</Trans>
					) : (
						<Trans>Approve, up to {most}</Trans>
					)}
				</Button>
			</footer>
		</section>
	);
}
