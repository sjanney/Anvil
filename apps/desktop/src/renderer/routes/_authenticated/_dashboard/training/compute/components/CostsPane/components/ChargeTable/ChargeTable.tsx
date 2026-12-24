import type { Charge, RunStarter } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { LuCheck, LuCopy } from "react-icons/lu";
import { useCopyToClipboard } from "renderer/hooks/useCopyToClipboard";
import { ProviderLogo } from "../../../../../../components/ProviderLogo";
import { PROVIDER_NAMES } from "../../../../../../utils/providerNames";
import { shortGpuName } from "../../../../../../utils/shortGpuName";
import { TABLE_CELL, TABLE_HEAD } from "../../../../../constants";
import { costsCsv } from "../../utils/costsCsv";

const ANYONE = "anyone";

/** Every run that cost money this month. */
export function ChargeTable({
	charges,
	projectNames,
	now,
}: {
	charges: Charge[];
	projectNames: ReadonlyMap<string, string>;
	now: number;
}) {
	const { t } = useLingui();
	const { formatCurrency, formatDate } = useFormat();
	const { copyToClipboard, copied } = useCopyToClipboard();
	const [starter, setStarter] = useState<RunStarter | typeof ANYONE>(ANYONE);
	const shown = charges
		.filter(({ startedBy }) => starter === ANYONE || startedBy === starter)
		.toSorted((a, b) => b.startedAt - a.startedAt);
	const total = shown.reduce((sum, { usd }) => sum + usd, 0);

	const copy = () =>
		void copyToClipboard(costsCsv(shown, { projectNames, now })).catch(() =>
			toast.error(t`Could not copy to the clipboard`),
		);

	return (
		<section className="min-w-0 space-y-1.5">
			<div className="flex flex-wrap items-center gap-2">
				<h3 className="min-w-0 flex-1 text-muted-foreground text-xs">
					<Trans>Every charge</Trans>
				</h3>
				<Select
					value={starter}
					onValueChange={(value: RunStarter | typeof ANYONE) =>
						setStarter(value)
					}
				>
					<SelectTrigger
						size="sm"
						aria-label={t`Started by`}
						className="h-6 text-xs data-[size=sm]:h-6"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANYONE}>
							<Trans>Anyone</Trans>
						</SelectItem>
						<SelectItem value="user">
							<Trans context="who started a run">You</Trans>
						</SelectItem>
						<SelectItem value="agent">
							<Trans>Agents</Trans>
						</SelectItem>
					</SelectContent>
				</Select>
				<Button
					size="xs"
					variant="outline"
					onClick={copy}
					disabled={shown.length === 0}
				>
					{copied ? <LuCheck aria-hidden /> : <LuCopy aria-hidden />}
					{copied ? <Trans>Copied</Trans> : <Trans>Copy as CSV</Trans>}
				</Button>
			</div>
			{shown.length === 0 ? (
				<p className="text-[13px]">
					<Trans>No charges this month.</Trans>
				</p>
			) : (
				<div className="overflow-x-auto">
					<table className="w-full text-[13px]">
						<thead>
							<tr>
								<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
									<Trans>Date</Trans>
								</th>
								<th scope="col" className={cn(TABLE_HEAD, "pl-3 text-left")}>
									<Trans context="a training run">Run</Trans>
								</th>
								<th scope="col" className={cn(TABLE_HEAD, "pl-3 text-left")}>
									<Trans>Where</Trans>
								</th>
								<th scope="col" className={cn(TABLE_HEAD, "pl-3 text-left")}>
									<Trans>Started by</Trans>
								</th>
								<th scope="col" className={cn(TABLE_HEAD, "pl-3 text-right")}>
									<Trans context="how long a run took">Time</Trans>
								</th>
								<th scope="col" className={cn(TABLE_HEAD, "pl-3 text-right")}>
									<Trans>Cost</Trans>
								</th>
							</tr>
						</thead>
						<tbody>
							{shown.map((charge) => {
								const cell = cn(TABLE_CELL, "whitespace-nowrap pl-3");
								return (
									<tr key={`${charge.runId}:${charge.startedAt}`}>
										<td className={cn(TABLE_CELL, "whitespace-nowrap")}>
											{formatDate(charge.startedAt, {
												month: "short",
												day: "numeric",
											})}
										</td>
										<th
											scope="row"
											className={cn(
												cell,
												"w-2/5 min-w-32 max-w-0 truncate text-left font-normal",
											)}
										>
											<Link
												to="/training/$runId"
												params={{ runId: charge.runId }}
												title={charge.runName}
												className="hover:underline"
											>
												{charge.runName}
											</Link>
										</th>
										<td className={cn(cell, "text-muted-foreground")}>
											<span className="flex items-center gap-2">
												<ProviderLogo provider={charge.provider} />
												{PROVIDER_NAMES[charge.provider]},{" "}
												{shortGpuName(charge.gpuType)}
											</span>
										</td>
										<td className={cn(cell, "text-muted-foreground")}>
											{charge.startedBy === "agent" ? (
												<Trans>Agents</Trans>
											) : (
												<Trans context="who started a run">You</Trans>
											)}
										</td>
										<td className={cn(cell, "text-right tabular-nums")}>
											{formatElapsed(
												charge.startedAt,
												charge.finishedAt ?? now,
											)}
										</td>
										<td className={cn(cell, "text-right tabular-nums")}>
											{!charge.confirmed && (
												<span className="mr-1.5 text-muted-foreground text-xs">
													<Trans>estimate</Trans>
												</span>
											)}
											{formatCurrency(charge.usd)}
										</td>
									</tr>
								);
							})}
							<tr>
								<th
									scope="row"
									colSpan={5}
									className={cn(TABLE_CELL, "text-left font-medium")}
								>
									<Trans>Total shown</Trans>
								</th>
								<td
									className={cn(
										TABLE_CELL,
										"text-right font-medium tabular-nums",
									)}
								>
									{formatCurrency(total)}
								</td>
							</tr>
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
