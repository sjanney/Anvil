import type { TrainingCompute } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Progress } from "@superset/ui/progress";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";

const MIB = 1024 ** 2;

export function GpuList({ gpus }: { gpus: TrainingCompute["gpus"] }) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const formatBytes = useFormatBytes();
	return (
		<ul className="divide-y divide-border border-border border-t">
			{gpus.map((gpu) => {
				const share =
					gpu.usedMiB !== null && gpu.memoryMiB
						? Math.min(1, gpu.usedMiB / gpu.memoryMiB)
						: null;
				const meters = [
					{
						key: "memory",
						label: t`Memory`,
						text:
							gpu.usedMiB === null || gpu.memoryMiB === null
								? "—"
								: `${formatBytes(gpu.usedMiB * MIB)} / ${formatBytes(gpu.memoryMiB * MIB)}`,
						share,
					},
					{
						key: "usage",
						label: t`Usage`,
						text:
							gpu.utilization === null
								? "—"
								: formatNumber(gpu.utilization / 100, { style: "percent" }),
						share:
							gpu.utilization === null
								? null
								: Math.min(1, gpu.utilization / 100),
					},
				];
				return (
					<li key={gpu.id} className="space-y-2 px-4 py-3">
						<p className="truncate text-sm">
							<span className="font-medium">{gpu.name}</span>{" "}
							<span className="text-muted-foreground">
								{t({
									message: `GPU ${String(gpu.id)}`,
									context: "which GPUs a training run uses",
								})}
							</span>
						</p>
						<dl className="grid grid-cols-2 gap-4 text-xs">
							{meters.map((meter) => (
								<div key={meter.key}>
									<div className="flex justify-between gap-2">
										<dt className="text-muted-foreground">{meter.label}</dt>
										<dd className="tabular-nums">{meter.text}</dd>
									</div>
									{meter.share !== null && (
										<Progress
											aria-label={meter.label}
											value={meter.share * 100}
											className="mt-1.5 h-1.5"
										/>
									)}
								</div>
							))}
						</dl>
					</li>
				);
			})}
		</ul>
	);
}
