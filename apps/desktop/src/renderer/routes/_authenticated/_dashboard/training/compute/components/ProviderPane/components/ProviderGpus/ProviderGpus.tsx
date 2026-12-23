import type { ProviderGpu } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useFormat } from "@superset/i18n/use-format";
import { Skeleton } from "@superset/ui/skeleton";
import { cn } from "@superset/ui/utils";
import { shortGpuName } from "../../../../../../utils/shortGpuName";
import { TABLE_CELL, TABLE_HEAD } from "../../../../../constants";

export function ProviderGpus({
	gpus,
	error,
}: {
	/** Undefined while the prices load. */
	gpus: ProviderGpu[] | undefined;
	error: unknown;
}) {
	const { formatCurrency, formatNumber } = useFormat();
	return (
		<section className="min-w-0">
			<h3 className="text-muted-foreground text-xs">
				<Trans>GPUs and prices</Trans>
			</h3>
			{error ? (
				<p role="alert" className="pt-1.5 text-[13px] text-muted-foreground">
					{errorMessage(error)}
				</p>
			) : !gpus ? (
				<Skeleton className="mt-1.5 h-24 w-full" />
			) : gpus.length === 0 ? (
				<p className="pt-1.5 text-[13px]">
					<Trans>No GPU is offered now.</Trans>
				</p>
			) : (
				<div className="max-h-72 overflow-auto">
					<table className="w-full text-[13px]">
						<thead>
							<tr>
								<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
									<Trans>GPU</Trans>
								</th>
								<th scope="col" className={cn(TABLE_HEAD, "pl-4 text-right")}>
									<Trans>Memory</Trans>
								</th>
								<th scope="col" className={cn(TABLE_HEAD, "pl-4 text-right")}>
									<Trans>Per hour</Trans>
								</th>
								<th scope="col" className={cn(TABLE_HEAD, "pl-4 text-right")}>
									<Trans>Now</Trans>
								</th>
							</tr>
						</thead>
						<tbody>
							{gpus.map((gpu) => (
								<tr key={gpu.gpuType}>
									<th
										scope="row"
										className={cn(TABLE_CELL, "text-left font-normal")}
									>
										{shortGpuName(gpu.name)}
									</th>
									<td
										className={cn(TABLE_CELL, "pl-4 text-right tabular-nums")}
									>
										{formatNumber(gpu.memoryGiB, {
											style: "unit",
											unit: "gigabyte",
										})}
									</td>
									<td
										className={cn(TABLE_CELL, "pl-4 text-right tabular-nums")}
									>
										{gpu.usdPerHour > 0 ? (
											formatCurrency(gpu.usdPerHour)
										) : (
											<Trans>No price</Trans>
										)}
									</td>
									<td
										className={cn(
											TABLE_CELL,
											"pl-4 text-right text-muted-foreground",
										)}
									>
										{gpu.available ? (
											<Trans context="a GPU that can be rented">Free</Trans>
										) : (
											<Trans context="a GPU that can be rented">Taken</Trans>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}
