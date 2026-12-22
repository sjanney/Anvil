import type { TrainingLimits } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { ComputePane } from "../ComputePane";
import { ComputeVerdict } from "../ComputeVerdict";

export interface LimitsValue extends Omit<TrainingLimits, "maxQueuedRuns"> {
	interpreter: string | null;
}

function readForm(form: HTMLFormElement): LimitsValue {
	const data = new FormData(form);
	return {
		interpreter: String(data.get("interpreter") ?? "").trim() || null,
		maxRunMinutes: Math.round(Number(data.get("hours")) * 60),
		stallMinutes: Math.round(Number(data.get("stall"))),
		minFreeDiskGiB: Number(data.get("disk")),
	};
}

/** The Python that runs use, and when Anvil stops or holds a run. */
export function LimitsPane({
	value,
	isSaving,
	error,
	onSave,
	back,
}: {
	value: LimitsValue;
	isSaving: boolean;
	error: string | null;
	onSave: (value: LimitsValue) => void;
	back?: ReactNode;
}) {
	const id = useId();
	const [isChanged, setChanged] = useState(false);
	const [savedValue, setSavedValue] = useState(value);
	const [resets, setResets] = useState(0);
	if (JSON.stringify(savedValue) !== JSON.stringify(value)) {
		setSavedValue(value);
		setChanged(false);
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

	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		onSave(readForm(event.currentTarget));
	};

	return (
		<ComputePane
			back={back}
			title={<Trans>Limits</Trans>}
			actions={
				<>
					{isChanged && (
						<Button
							size="xs"
							variant="ghost"
							disabled={isSaving}
							onClick={() => {
								setResets(resets + 1);
								setChanged(false);
							}}
						>
							<Trans>Discard</Trans>
						</Button>
					)}
					<Button
						type="submit"
						form={id}
						size="xs"
						disabled={!isChanged || isSaving}
					>
						<Trans>Save</Trans>
					</Button>
				</>
			}
		>
			<ComputeVerdict
				title={<Trans>These limits apply to every run on this machine</Trans>}
			>
				<Trans>
					Anvil also stops a run when its loss explodes or is not a number.
				</Trans>
			</ComputeVerdict>
			<form
				id={id}
				key={`${JSON.stringify(value)}:${resets}`}
				onSubmit={submit}
				onInput={(event) =>
					setChanged(
						JSON.stringify(readForm(event.currentTarget)) !==
							JSON.stringify({
								interpreter: value.interpreter,
								maxRunMinutes: value.maxRunMinutes,
								stallMinutes: value.stallMinutes,
								minFreeDiskGiB: value.minFreeDiskGiB,
							}),
					)
				}
				className="grid gap-x-6 gap-y-4 @min-[560px]:grid-cols-[13rem_minmax(0,1fr)]"
			>
				<Label
					htmlFor={`${id}-python`}
					className="h-8 items-center font-normal text-[13px]"
				>
					<Trans>Python executable</Trans>
				</Label>
				<div className="space-y-1.5">
					<Input
						id={`${id}-python`}
						name="interpreter"
						defaultValue={value.interpreter ?? ""}
						placeholder="python3"
						className="h-8 max-w-lg text-[13px] md:text-[13px]"
					/>
					<p className="text-muted-foreground text-xs">
						<Trans>
							Use the Python that has your training packages, for example the
							one in your virtual environment.
						</Trans>
					</p>
				</div>
				{fields.map(({ name, label, hint, min, max, defaultValue }) => (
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
								min={min}
								max={max}
								step="any"
								required
								defaultValue={defaultValue}
								className="h-8 w-32 text-[13px] tabular-nums md:text-[13px]"
							/>
							<p className="text-muted-foreground text-xs">{hint}</p>
						</div>
					</div>
				))}
			</form>
			{error && (
				<p role="alert" className="text-[13px] text-destructive">
					{error}
				</p>
			)}
		</ComputePane>
	);
}
