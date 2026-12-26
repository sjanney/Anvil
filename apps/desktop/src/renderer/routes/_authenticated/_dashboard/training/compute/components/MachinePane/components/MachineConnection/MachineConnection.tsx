import type { Machine } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { PaneSection } from "../../../../../components/PaneSection";

/** How Anvil reaches the machine, and what the machine has. */
export function MachineConnection({
	machine: { target, interpreter, lastCheck },
	now,
}: {
	machine: Machine;
	now: number;
}) {
	const { formatRelativeTime } = useFormat();
	const formatBytes = useFormatBytes();
	const bytes = (value: number | null | undefined) =>
		value === null || value === undefined ? null : formatBytes(value);
	const facts = [
		{ key: "target", label: <Trans>Address</Trans>, value: target },
		{ key: "interpreter", label: <Trans>Python</Trans>, value: interpreter },
		{
			key: "version",
			label: <Trans>Version</Trans>,
			value: lastCheck?.python,
		},
		{
			key: "platform",
			label: <Trans context="operating system">System</Trans>,
			value: lastCheck?.platform,
		},
		{
			key: "memory",
			label: <Trans>Memory</Trans>,
			value: bytes(lastCheck?.memoryBytes),
		},
		{
			key: "disk",
			label: <Trans>Free disk</Trans>,
			value: bytes(lastCheck?.freeDiskBytes),
		},
		{
			key: "checked",
			label: <Trans>Last check</Trans>,
			value: lastCheck ? (
				formatRelativeTime(lastCheck.checkedAt, now)
			) : (
				<Trans context="a check of a machine">Never</Trans>
			),
		},
	].filter(({ value }) => value);
	return (
		<PaneSection title={<Trans>Connection</Trans>}>
			<dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 pt-1 text-[13px] leading-7">
				{facts.map(({ key, label, value }) => (
					<div key={key} className="contents">
						<dt className="text-muted-foreground">{label}</dt>
						<dd className="select-text break-words tabular-nums">{value}</dd>
					</div>
				))}
			</dl>
		</PaneSection>
	);
}
