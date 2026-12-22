import type { TrainingCompute } from "@anvil/core";
import { Plural, Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";

const GIB = 1024 ** 3;

export function MachineFacts({
	compute: { processor, memoryBytes, python },
}: {
	compute: Pick<TrainingCompute, "processor" | "memoryBytes" | "python">;
}) {
	const { formatNumber } = useFormat();
	const facts = [
		{
			key: "processor",
			label: <Trans>Processor</Trans>,
			value: processor && (
				<span title={processor.name}>
					{processor.name},{" "}
					<Plural value={processor.cores} one="# core" other="# cores" />
				</span>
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
			key: "python",
			label: <Trans>Python</Trans>,
			value: python?.replace(/^Python /, "") ?? <Trans>Not found</Trans>,
		},
	];
	return (
		<dl className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 border-border border-t px-3.5 py-2.5 text-xs leading-[1.4rem]">
			{facts.map(({ key, label, value }) => (
				<div key={key} className="contents">
					<dt className="text-muted-foreground">{label}</dt>
					<dd className="truncate tabular-nums">{value ?? "—"}</dd>
				</div>
			))}
		</dl>
	);
}
