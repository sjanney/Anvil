import type { Costs } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { useId } from "react";
import { LuCpu, LuServer } from "react-icons/lu";
import { ProviderLogo } from "../../../../../components/ProviderLogo";
import { PROVIDER_NAMES } from "../../../../../utils/providerNames";
import { shortGpuName } from "../../../../../utils/shortGpuName";
import { machineGpuName } from "../../../../compute/utils/processors";
import type { PlaceOption } from "../../utils/placeOptions";

/** The places that a run can train on. One that cannot take it says why. */
export function RunOnList({
	options,
	selected,
	localName,
	costs,
	onSelect,
}: {
	options: PlaceOption[];
	selected: string;
	/** The processor of this machine. */
	localName: string | null;
	costs: Costs | undefined;
	onSelect: (key: string) => void;
}) {
	const id = useId();
	const { formatCurrency } = useFormat();

	const status = ({ problem, machine, gpu, maxUsd }: PlaceOption) => {
		const cost = formatCurrency(maxUsd ?? 0);
		const runLimit = formatCurrency(costs?.limits.maxUsdPerRun ?? 0);
		const monthLimit = formatCurrency(costs?.limits.maxUsdPerMonth ?? 0);
		switch (problem) {
			case "unreachable":
				return <Trans>Not reachable at the last check</Trans>;
			case "unusable":
				return machine?.lastCheck?.problem;
			case "unsupported":
				return <Trans>Not available yet</Trans>;
			case "disconnected":
				return <Trans>Connect it on the Compute page</Trans>;
			case "unavailable":
				return <Trans>None is free now</Trans>;
			case "no_price":
				return <Trans>No price, so Anvil cannot limit the cost</Trans>;
			case "no_limit":
				return <Trans>Paid runs are off. Set limits on Compute.</Trans>;
			case "run_limit":
				return (
					<Trans>
						Could cost {cost}, over your {runLimit} limit for a run
					</Trans>
				);
			case "month_limit":
				return (
					<Trans>
						Could cost {cost}, over your {monthLimit} limit for the month
					</Trans>
				);
			default:
				if (gpu) return <Trans>Up to {cost} for this run</Trans>;
				if (machine)
					return machine.lastCheck ? (
						<Trans>Ready at the last check</Trans>
					) : (
						<Trans>Not checked yet</Trans>
					);
				return <Trans>Trains here</Trans>;
		}
	};

	return (
		<fieldset className="min-w-0 space-y-2">
			<legend className="mb-2 font-medium text-sm">
				<Trans>Run on</Trans>
			</legend>
			<div className="grid max-h-56 grid-cols-[1.625rem_minmax(0,1fr)_minmax(0,1.3fr)_auto] gap-x-2 divide-y divide-border overflow-y-auto rounded-md border">
				{options.map((option) => {
					const { key, machine, provider, gpu, usdPerHour, problem } = option;
					const Icon = machine ? LuServer : LuCpu;
					const price = formatCurrency(usdPerHour ?? 0);
					const note = gpu
						? shortGpuName(gpu.name)
						: machine
							? machineGpuName(machine)
							: provider
								? null
								: localName;
					return (
						<label
							key={key}
							htmlFor={`${id}-${key}`}
							className={cn(
								"col-span-full grid min-h-8 cursor-pointer grid-cols-subgrid items-center px-2.5 py-1 text-[13px] hover:bg-fill-hover has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/60 has-[:focus-visible]:ring-inset",
								selected === key && "bg-fill-selected hover:bg-fill-selected",
								problem &&
									"cursor-default text-muted-foreground hover:bg-transparent",
							)}
						>
							<input
								id={`${id}-${key}`}
								type="radio"
								name="run-on"
								value={key}
								checked={selected === key}
								disabled={!!problem}
								onChange={() => onSelect(key)}
								className="sr-only"
							/>
							{provider ? (
								<ProviderLogo provider={provider} />
							) : (
								<Icon aria-hidden className="size-3.5 text-muted-foreground" />
							)}
							<span className="min-w-0 truncate">
								{provider ? (
									PROVIDER_NAMES[provider]
								) : machine ? (
									machine.name
								) : (
									<Trans>This machine</Trans>
								)}{" "}
								<span className="text-muted-foreground">{note}</span>
							</span>
							<span
								className="min-w-0 break-words text-muted-foreground text-xs"
								title={machine?.lastCheck?.problem ?? undefined}
							>
								{status(option)}
							</span>
							<span className="text-right tabular-nums">
								{usdPerHour !== null ? (
									<Trans context="price for an hour">{price}/h</Trans>
								) : provider ? null : (
									<Trans context="it costs nothing">Free</Trans>
								)}
							</span>
						</label>
					);
				})}
			</div>
		</fieldset>
	);
}
