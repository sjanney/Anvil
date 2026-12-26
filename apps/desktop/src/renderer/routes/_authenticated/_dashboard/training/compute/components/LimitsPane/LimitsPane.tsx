import type { SpendingLimits, TrainingLimits } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { Switch } from "@superset/ui/switch";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { PaneSummary } from "../../../components/PaneSummary";
import { ComputePane } from "../ComputePane";
import { SpendingFields } from "./components/SpendingFields";

export interface LimitsValue
	extends Omit<
		TrainingLimits,
		"maxQueuedRuns" | "keepLastCheckpoints" | "keepAwake"
	> {
	interpreter: string | null;
	/** Absent for a host that cannot remove old checkpoints. */
	keepLastCheckpoints?: number;
	/** Absent for a host that cannot keep its computer awake. */
	keepAwake?: boolean;
}

function readSpending(form: HTMLFormElement): SpendingLimits {
	const data = new FormData(form);
	return {
		maxUsdPerMonth: Number(data.get("usdPerMonth")),
		maxUsdPerRun: Number(data.get("usdPerRun")),
	};
}

function readForm(form: HTMLFormElement): LimitsValue {
	const data = new FormData(form);
	return {
		interpreter: String(data.get("interpreter") ?? "").trim() || null,
		maxRunMinutes: Math.round(Number(data.get("hours")) * 60),
		stallMinutes: Math.round(Number(data.get("stall"))),
		minFreeDiskGiB: Number(data.get("disk")),
		...(data.has("checkpoints") && {
			keepLastCheckpoints: Math.round(Number(data.get("checkpoints"))),
		}),
		...(form.elements.namedItem("keepAwake") && {
			keepAwake: data.has("keepAwake"),
		}),
	};
}

/** The Python that runs use, and when Anvil stops or holds a run. */
export function LimitsPane({
	value,
	spending,
	isSaving,
	error,
	onSave,
	back,
	setup,
}: {
	value: LimitsValue;
	/** Set when this host can rent GPUs. */
	spending?: SpendingLimits;
	isSaving: boolean;
	error: string | null;
	/** The spending limits come only when they changed. */
	onSave: (value: LimitsValue, spending?: SpendingLimits) => void;
	back?: ReactNode;
	/** If the Python has the training packages. */
	setup?: ReactNode;
}) {
	const id = useId();
	const [isChanged, setChanged] = useState(false);
	const saved = JSON.stringify([
		value.interpreter,
		value.maxRunMinutes,
		value.stallMinutes,
		value.minFreeDiskGiB,
		value.keepLastCheckpoints,
		value.keepAwake,
		spending?.maxUsdPerMonth,
		spending?.maxUsdPerRun,
	]);
	const [savedValue, setSavedValue] = useState(saved);
	const [resets, setResets] = useState(0);
	if (savedValue !== saved) {
		setSavedValue(saved);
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
		...(value.keepLastCheckpoints === undefined
			? []
			: [
					{
						name: "checkpoints",
						label: <Trans>Last checkpoints to keep</Trans>,
						hint: (
							<Trans>
								0 keeps all. Otherwise, when a run ends, Anvil deletes older
								checkpoints. It keeps the best one, those you keep and those
								another run needs.
							</Trans>
						),
						min: 0,
						max: 1000,
						defaultValue: value.keepLastCheckpoints,
					},
				]),
	];

	const submit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		const next = spending && readSpending(event.currentTarget);
		const isNewSpending =
			next?.maxUsdPerMonth !== spending?.maxUsdPerMonth ||
			next?.maxUsdPerRun !== spending?.maxUsdPerRun;
		onSave(readForm(event.currentTarget), isNewSpending ? next : undefined);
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
			<PaneSummary
				title={<Trans>These limits apply to every run on this machine</Trans>}
			>
				<Trans>
					Anvil also stops a run when its loss explodes or is not a number.
				</Trans>
			</PaneSummary>
			<form
				id={id}
				key={`${saved}:${resets}`}
				onSubmit={submit}
				onChange={(event) => {
					const form = readForm(event.currentTarget);
					const money = spending && readSpending(event.currentTarget);
					setChanged(
						JSON.stringify([
							form.interpreter,
							form.maxRunMinutes,
							form.stallMinutes,
							form.minFreeDiskGiB,
							form.keepLastCheckpoints,
							form.keepAwake,
							money?.maxUsdPerMonth,
							money?.maxUsdPerRun,
						]) !== saved,
					);
				}}
				className="grid gap-x-6 gap-y-4 rounded-lg border border-border/70 bg-[var(--anvil-surface)] p-4 @min-[560px]:grid-cols-[13rem_minmax(0,1fr)]"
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
					{setup}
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
				{value.keepAwake !== undefined && (
					<>
						<Label
							htmlFor={`${id}-awake`}
							className="h-8 items-center font-normal text-[13px]"
						>
							<Trans>Keep a Mac awake during runs</Trans>
						</Label>
						<div className="space-y-1.5">
							<div className="flex h-8 items-center">
								<Switch
									id={`${id}-awake`}
									name="keepAwake"
									defaultChecked={value.keepAwake}
								/>
							</div>
							<p className="text-muted-foreground text-xs">
								<Trans>
									Also for 10 minutes after a run, so that an agent can start
									the next one. A Mac with a closed lid still sleeps.
								</Trans>
							</p>
						</div>
					</>
				)}
				{spending && <SpendingFields id={id} value={spending} />}
			</form>
			{error && (
				<p role="alert" className="text-[13px] text-destructive">
					{error}
				</p>
			)}
		</ComputePane>
	);
}
