import type { SpendingLimits } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";

/** The most that rented GPUs may cost. Sits in the grid of the limits form. */
export function SpendingFields({
	id,
	value,
}: {
	id: string;
	value: SpendingLimits;
}) {
	const isOff = value.maxUsdPerMonth <= 0 || value.maxUsdPerRun <= 0;
	const fields = [
		{
			name: "usdPerMonth",
			label: <Trans>Most to spend in a month (USD)</Trans>,
			hint: <Trans>For all providers together.</Trans>,
			defaultValue: value.maxUsdPerMonth,
		},
		{
			name: "usdPerRun",
			label: <Trans>Most to spend on one run (USD)</Trans>,
			hint: (
				<Trans>The price for an hour times the time limit of the run.</Trans>
			),
			defaultValue: value.maxUsdPerRun,
		},
	];
	return (
		<>
			<div className="col-span-full space-y-0.5 border-border border-t pt-4">
				<h2 className="font-medium text-[13px]">
					<Trans>Paid runs</Trans>
				</h2>
				<p className="text-[13px] text-muted-foreground">
					<Trans>
						Anvil refuses a run that could cost more than these. 0 turns paid
						runs off.
					</Trans>
				</p>
				{isOff && (
					<output className="block text-[13px]">
						<Trans>Paid runs are off now.</Trans>
					</output>
				)}
			</div>
			{fields.map(({ name, label, hint, defaultValue }) => (
				<div key={name} className="contents">
					<Label
						htmlFor={`${id}-${name}`}
						className="h-8 items-center font-normal text-[13px]"
					>
						{label}
					</Label>
					<div className="space-y-1.5">
						<Input
							id={`${id}-${name}`}
							name={name}
							type="number"
							min={0}
							max={1_000_000}
							step="any"
							required
							defaultValue={defaultValue}
							className="h-8 w-32 text-[13px] tabular-nums md:text-[13px]"
						/>
						<p className="text-muted-foreground text-xs">{hint}</p>
					</div>
				</div>
			))}
		</>
	);
}
