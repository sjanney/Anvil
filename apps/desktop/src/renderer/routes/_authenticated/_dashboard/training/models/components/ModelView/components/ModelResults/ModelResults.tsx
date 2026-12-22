import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { TABLE_CELL, TABLE_HEAD } from "../../../../../constants";
import { distinctNames } from "../../../../../utils/distinctNames";
import { metricFormat, metricLabel } from "../../../../../utils/runMetrics";
import type { ModelResult } from "../../../../utils/modelResults";

const DECIMALS = { maximumFractionDigits: 1 };

/** Your finished runs with this model. A column shows only when a run measured it. */
export function ModelResults({ results }: { results: ModelResult[] }) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const formatBytes = useFormatBytes();
	const names = distinctNames(results.map(({ name }) => name));
	const columns: {
		key: string;
		label: ReactNode;
		read: (result: ModelResult) => string | null;
	}[] = [
		{
			key: "latency",
			label: <Trans>p95 latency</Trans>,
			read: ({ p95LatencyMs: value }: ModelResult) =>
				value === null
					? null
					: formatNumber(value, {
							...DECIMALS,
							style: "unit",
							unit: "millisecond",
						}),
		},
		{
			key: "speed",
			label: <Trans>Tokens/s</Trans>,
			read: ({ tokensPerSecond: value }: ModelResult) =>
				value === null ? null : formatNumber(value, DECIMALS),
		},
		{
			key: "memory",
			label: <Trans>Peak memory</Trans>,
			read: ({ peakMemoryBytes: value }: ModelResult) =>
				value === null ? null : formatBytes(value),
		},
		{
			key: "steps",
			label: <Trans>Steps/min</Trans>,
			read: ({ stepsPerMinute: value }: ModelResult) =>
				value === null ? null : formatNumber(value, DECIMALS),
		},
	].filter(({ read }) => results.some((result) => read(result) !== null));

	return (
		<section className="@container">
			<h3 className="text-muted-foreground text-xs">
				<Trans>Your results with this model</Trans>
			</h3>
			<div className="overflow-x-auto">
				<table className="w-full text-[13px]">
					<thead>
						<tr>
							<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
								<Trans context="a training run">Run</Trans>
							</th>
							<th scope="col" className={cn(TABLE_HEAD, "pl-4 text-right")}>
								<Trans>Result</Trans>
							</th>
							{columns.map(({ key, label }) => (
								<th
									key={key}
									scope="col"
									className={cn(
										TABLE_HEAD,
										"whitespace-nowrap pl-4 text-right",
									)}
								>
									{label}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{results.map((result, index) => (
							<tr key={result.id}>
								<th
									scope="row"
									className={cn(
										TABLE_CELL,
										"w-2/5 max-w-0 truncate text-left font-normal",
									)}
								>
									<Link
										to="/training/$runId"
										params={{ runId: result.id }}
										title={result.name}
										className="hover:underline"
									>
										{names[index]}
									</Link>
									{result.seed !== null && (
										<span className="ml-1.5 text-muted-foreground tabular-nums">
											{t`seed ${formatNumber(result.seed)}`}
										</span>
									)}
								</th>
								<td
									className={cn(
										TABLE_CELL,
										"whitespace-nowrap pl-4 text-right tabular-nums",
									)}
								>
									<span className="mr-2 text-muted-foreground text-xs">
										{metricLabel(result.metric.key)}
									</span>
									{formatNumber(
										result.metric.value,
										metricFormat(result.metric.key, result.metric.value),
									)}
								</td>
								{columns.map(({ key, read }) => (
									<td
										key={key}
										className={cn(
											TABLE_CELL,
											"whitespace-nowrap pl-4 text-right tabular-nums",
										)}
									>
										{read(result) ?? (
											<span className="text-muted-foreground">—</span>
										)}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</section>
	);
}
