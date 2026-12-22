import type { TrainingCompute } from "@anvil/core";
import { Plural, Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import { GpuList } from "../GpuList";

const GIB = 1024 ** 3;

export function DevicePanel({ compute }: { compute: TrainingCompute }) {
	const formatBytes = useFormatBytes();
	const { formatNumber } = useFormat();
	const { appleGpu, processor, memoryBytes, freeDiskBytes, gpus, python } =
		compute;
	const facts = [
		{
			key: "gpu",
			label: <Trans>GPU</Trans>,
			value: gpus.length ? (
				<Plural value={gpus.length} one="# NVIDIA GPU" other="# NVIDIA GPUs" />
			) : appleGpu ? (
				<Trans>{appleGpu.name} (shares the main memory)</Trans>
			) : (
				<Trans>None found. Runs use the processor.</Trans>
			),
		},
		{
			key: "processor",
			label: <Trans>Processor</Trans>,
			value: processor && (
				<>
					{processor.name} ·{" "}
					<Plural value={processor.cores} one="# core" other="# cores" />
				</>
			),
		},
		{
			key: "memory",
			label: <Trans>Memory</Trans>,
			value: memoryBytes
				? formatNumber(Math.round(memoryBytes / GIB), {
						style: "unit",
						unit: "gigabyte",
					})
				: null,
		},
		{
			key: "disk",
			label: <Trans>Free disk space</Trans>,
			value: freeDiskBytes === null ? null : formatBytes(freeDiskBytes),
		},
		{
			key: "python",
			label: <Trans>Python</Trans>,
			value: python?.replace(/^Python /, "") ?? <Trans>Not found</Trans>,
		},
	];
	return (
		<section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
			<h2 className="px-4 pt-3 pb-1 font-medium text-base">
				<Trans>This machine</Trans>
			</h2>
			<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 px-4 pb-4 text-sm">
				{facts.map(({ key, label, value }) => (
					<div key={key} className="contents">
						<dt className="text-muted-foreground">{label}</dt>
						<dd className="break-words tabular-nums">{value ?? "—"}</dd>
					</div>
				))}
			</dl>
			{gpus.length > 0 && <GpuList gpus={gpus} />}
		</section>
	);
}
