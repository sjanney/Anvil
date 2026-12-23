import type { MachineCheck } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { LuCircleCheck, LuCircleX } from "react-icons/lu";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { machineGpuName } from "../../../../utils/processors";

/** Whether runs can train on the machine, and what it has. */
export function MachineCheckResult({ check }: { check: MachineCheck }) {
	const { t } = useLingui();
	const { formatList } = useFormat();
	const formatBytes = useFormatBytes();
	const isUsable = check.reachable && check.problem === null;
	const facts = [
		check.platform,
		check.python,
		machineGpuName({ lastCheck: check }),
		check.freeDiskBytes === null
			? null
			: t`${formatBytes(check.freeDiskBytes)} free`,
	].filter((fact): fact is string => !!fact);
	const Icon = isUsable ? LuCircleCheck : LuCircleX;
	return (
		<output className="flex gap-2 rounded-md border px-3 py-2.5">
			<Icon
				aria-hidden
				className={
					isUsable
						? "mt-0.5 size-3.5 shrink-0 text-muted-foreground"
						: "mt-0.5 size-3.5 shrink-0 text-destructive"
				}
			/>
			<div className="min-w-0 space-y-0.5 text-[13px]">
				<p className="break-words font-medium">
					{isUsable ? (
						<Trans>Ready for runs</Trans>
					) : check.reachable ? (
						<Trans>Runs cannot train on this machine</Trans>
					) : (
						<Trans>Anvil could not reach this machine</Trans>
					)}
				</p>
				{check.problem && (
					<p className="select-text break-words text-muted-foreground">
						{check.problem}
					</p>
				)}
				{facts.length > 0 && (
					<p className="break-words text-muted-foreground">
						{formatList(facts, { type: "unit", style: "short" })}
					</p>
				)}
				{isUsable && check.gpus.length === 0 && (
					<p className="text-muted-foreground">
						<Trans>Anvil found no GPU. Runs there use the CPU.</Trans>
					</p>
				)}
			</div>
		</output>
	);
}
