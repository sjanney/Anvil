import type { MachineGpu } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { shortGpuName } from "../../../../../../utils/shortGpuName";
import {
	type MeasuredColumn,
	MeasuredTable,
} from "../../../../../components/MeasuredTable";
import { PaneSection } from "../../../../../components/PaneSection";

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
	const columns: MeasuredColumn<MachineGpu>[] = [
		{
			key: "usage",
			label: <Trans>Usage</Trans>,
			read: ({ utilization }) =>
				utilization === null ? null : percent(utilization),
		},
		{
			key: "memory",
			label: <Trans>Memory</Trans>,
			read: ({ usedMiB, memoryMiB }) => {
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
			read: ({ temperatureC }) =>
				temperatureC === null
					? null
					: formatNumber(temperatureC, { style: "unit", unit: "celsius" }),
		},
		{
			key: "power",
			label: <Trans context="electric power of a GPU">Power</Trans>,
			read: ({ powerW, powerLimitW }) =>
				powerW === null ? null : powerLimitW === null ? (
					<Trans context="watts">{watts(powerW)} W</Trans>
				) : (
					<Trans context="watts">
						{watts(powerW)} of {watts(powerLimitW)} W
					</Trans>
				),
		},
	];

	return (
		<PaneSection title={<Trans>GPUs at the last check</Trans>}>
			<MeasuredTable
				rows={gpus}
				columns={columns}
				nameLabel={<Trans>GPU</Trans>}
				nameClassName="whitespace-nowrap"
				keyOf={({ index }) => index}
				renderName={(gpu) => (
					<>
						{shortGpuName(gpu.name)}
						{gpus.length > 1 && (
							<span className="ml-1.5 text-muted-foreground tabular-nums">
								{formatNumber(gpu.index)}
							</span>
						)}
					</>
				)}
			/>
		</PaneSection>
	);
}
