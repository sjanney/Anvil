import type { MachineGpu } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { shortGpuName } from "../../../../../../utils/shortGpuName";
import { PaneSection } from "../../../../../components/PaneSection";
import { TABLE_CELL, TABLE_HEAD } from "../../../../../constants";

const MIB = 1024 ** 2;

/** The GPUs as they were at the last check. */
export function MachineGpus({ gpus }: { gpus: MachineGpu[] }) {
	const { formatNumber } = useFormat();
	const formatBytes = useFormatBytes();
	const percent = (value: number) =>
		formatNumber(value / 100, {
			style: "percent",
			maximumFractionDigits: 0,
		});
	const watts = (value: number) =>
		formatNumber(value, { maximumFractionDigits: 0 });
	const columns = [
		{
			key: "usage",
			label: <Trans>Usage</Trans>,
			read: ({ utilization }: MachineGpu) =>
				utilization === null ? null : percent(utilization),
		},
		{
			key: "memory",
			label: <Trans>Memory</Trans>,
			read: ({ usedMiB, memoryMiB }: MachineGpu) => {
				if (memoryMiB === null) return null;
				const total = formatBytes(memoryMiB * MIB);
				if (usedMiB === null) return total;
				const used = formatBytes(usedMiB * MIB);
				return (
					<Trans>
						{used} of {total}
					</Trans>
				);
			},
		},
		{
			key: "temperature",
			label: <Trans>Temperature</Trans>,
			read: ({ temperatureC }: MachineGpu) =>
				temperatureC === null
					? null
					: formatNumber(temperatureC, { style: "unit", unit: "celsius" }),
		},
		{
			key: "power",
			label: <Trans context="electric power of a GPU">Power</Trans>,
			read: ({ powerW, powerLimitW }: MachineGpu) =>
				powerW === null ? null : powerLimitW === null ? (
					<Trans context="watts">{watts(powerW)} W</Trans>
				) : (
					<Trans context="watts">
						{watts(powerW)} of {watts(powerLimitW)} W
					</Trans>
				),
		},
	].filter(({ read }) => gpus.some((gpu) => read(gpu) !== null));

	return (
		<PaneSection title={<Trans>GPUs at the last check</Trans>}>
			<div className="overflow-x-auto">
				<table className="w-full text-[13px]">
					<thead>
						<tr>
							<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
								<Trans>GPU</Trans>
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
						{gpus.map((gpu) => (
							<tr key={gpu.index}>
								<th
									scope="row"
									className={cn(
										TABLE_CELL,
										"whitespace-nowrap text-left font-normal",
									)}
								>
									{shortGpuName(gpu.name)}
									{gpus.length > 1 && (
										<span className="ml-1.5 text-muted-foreground tabular-nums">
											{formatNumber(gpu.index)}
										</span>
									)}
								</th>
								{columns.map(({ key, read }) => (
									<td
										key={key}
										className={cn(
											TABLE_CELL,
											"whitespace-nowrap pl-4 text-right tabular-nums",
										)}
									>
										{read(gpu) ?? "—"}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</PaneSection>
	);
}
