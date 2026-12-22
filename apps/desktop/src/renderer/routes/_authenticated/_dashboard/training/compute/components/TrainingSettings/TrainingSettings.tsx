import type { TrainingLimits } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import type { FormEvent, ReactNode } from "react";

export interface TrainingSettingsValue
	extends Omit<TrainingLimits, "maxQueuedRuns"> {
	interpreter: string | null;
}

export function TrainingSettings({
	value,
	isSaving,
	error,
	onSave,
}: {
	value: TrainingSettingsValue;
	isSaving: boolean;
	error: string | null;
	onSave: (value: TrainingSettingsValue) => void;
}) {
	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		onSave({
			interpreter: String(form.get("interpreter") ?? "").trim() || null,
			maxRunMinutes: Math.round(Number(form.get("hours")) * 60),
			stallMinutes: Math.round(Number(form.get("stall"))),
			minFreeDiskGiB: Number(form.get("disk")),
		});
	}
	const fields: {
		name: string;
		label: ReactNode;
		hint: ReactNode;
		min: number;
		max: number;
		defaultValue: number;
	}[] = [
		{
			name: "hours",
			label: <Trans>Longest run (hours)</Trans>,
			hint: <Trans>Anvil stops a run that takes longer.</Trans>,
			min: 0.1,
			max: 720,
			defaultValue: value.maxRunMinutes / 60,
		},
		{
			name: "stall",
			label: <Trans>Stop a silent run after (minutes)</Trans>,
			hint: (
				<Trans>For a run that prints nothing and saves no new metrics.</Trans>
			),
			min: 1,
			max: 43_200,
			defaultValue: value.stallMinutes,
		},
		{
			name: "disk",
			label: <Trans>Free disk space to keep (GiB)</Trans>,
			hint: (
				<Trans>
					Runs wait until this much space is free, so a checkpoint cannot fill
					your disk.
				</Trans>
			),
			min: 0,
			max: 100_000,
			defaultValue: value.minFreeDiskGiB,
		},
	];
	return (
		<section className="min-w-0 rounded-xl border border-border bg-card px-4 py-3">
			<h2 className="font-medium text-base">
				<Trans>Training settings</Trans>
			</h2>
			<form
				key={JSON.stringify(value)}
				onSubmit={submit}
				className="mt-3 space-y-4"
			>
				<div className="space-y-1.5">
					<Label htmlFor="training-python">
						<Trans>Python executable</Trans>
					</Label>
					<Input
						id="training-python"
						name="interpreter"
						defaultValue={value.interpreter ?? ""}
						placeholder="python3"
					/>
					<p className="text-muted-foreground text-xs">
						<Trans>
							Use the Python that has your training packages, for example the
							one in your virtual environment.
						</Trans>
					</p>
				</div>
				<div className="grid gap-4 @min-[460px]:grid-cols-2">
					{fields.map(({ name, label, hint, min, max, defaultValue }) => (
						<div key={name} className="space-y-1.5">
							<Label htmlFor={`training-${name}`}>{label}</Label>
							<Input
								id={`training-${name}`}
								name={name}
								type="number"
								min={min}
								max={max}
								step="any"
								required
								defaultValue={defaultValue}
							/>
							<p className="text-muted-foreground text-xs">{hint}</p>
						</div>
					))}
				</div>
				{error && (
					<p role="alert" className="text-destructive text-sm">
						{error}
					</p>
				)}
				<Button type="submit" size="sm" variant="outline" disabled={isSaving}>
					<Trans>Save</Trans>
				</Button>
			</form>
		</section>
	);
}
