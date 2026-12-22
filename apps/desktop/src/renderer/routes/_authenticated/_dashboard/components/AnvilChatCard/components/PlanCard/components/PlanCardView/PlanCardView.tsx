import type { PlanCard, RunSpec } from "@anvil/core";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Checkbox } from "@superset/ui/checkbox";
import { Input } from "@superset/ui/input";
import { Fragment, useId, useState } from "react";
import type { ChatCardChrome } from "../../../../types";
import {
	type PlanBase,
	type PlannedRun,
	planDuration,
	planRuns,
} from "../../../../utils/planRuns";
import { runTime } from "../../../../utils/runTime";
import { ChatCardFrame } from "../../../ChatCardFrame";
import { ChatCardSegments } from "../../../ChatCardSegments";

const SEED_CHOICES = [1, 2, 3, 5];

export function PlanCardView({
	card,
	title,
	chrome,
	bases,
	history,
	gpuCount,
	isStarting,
	onStart,
}: {
	card: PlanCard;
	title: string;
	chrome: ChatCardChrome;
	bases: readonly PlanBase[];
	/** Earlier runs, to leave out the seeds that they used. */
	history: readonly { spec: RunSpec }[];
	gpuCount: number;
	isStarting: boolean;
	onStart: (planned: PlannedRun[]) => void;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const id = useId();
	const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
	const [seeds, setSeeds] = useState(card.seeds);
	const [args, setArgs] = useState(card.args);
	const flags = Object.keys(card.args);
	const isComplete = flags.every((flag) => args[flag]?.trim());
	const isChanged =
		excluded.size > 0 ||
		seeds !== card.seeds ||
		flags.some((flag) => args[flag] !== card.args[flag]);
	const planned = planRuns(
		bases.filter((base) => !excluded.has(base.id)),
		{ seeds, args },
		history,
	);
	const duration = isComplete ? planDuration(planned, gpuCount) : null;
	return (
		<ChatCardFrame
			title={title}
			chrome={chrome}
			note={duration && <Trans>Times come from the earlier runs</Trans>}
			actions={
				<>
					{isChanged && (
						<Button
							size="sm"
							variant="ghost"
							onClick={() => {
								setExcluded(new Set());
								setSeeds(card.seeds);
								setArgs(card.args);
							}}
						>
							<Trans>Reset to suggestion</Trans>
						</Button>
					)}
					<Button
						size="sm"
						disabled={!planned.length || !isComplete || isStarting}
						onClick={() => onStart(planned)}
					>
						<Plural
							value={planned.length}
							one="Start # run"
							other="Start # runs"
						/>
					</Button>
				</>
			}
		>
			<div className="px-3 py-3">
				<div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
					<span className="self-start text-muted-foreground">
						<Trans>Repeat</Trans>
					</span>
					<ul className="space-y-1">
						{bases.map((base) => (
							<li key={base.id} className="flex min-w-0 items-center gap-2">
								{bases.length > 1 && (
									<Checkbox
										id={`${id}-${base.id}`}
										checked={!excluded.has(base.id)}
										onCheckedChange={(checked) => {
											const next = new Set(excluded);
											if (checked) next.delete(base.id);
											else next.add(base.id);
											setExcluded(next);
										}}
									/>
								)}
								<label
									htmlFor={`${id}-${base.id}`}
									className="min-w-0 truncate"
									title={base.spec.name}
								>
									{base.spec.name}
								</label>
							</li>
						))}
					</ul>
					<span className="text-muted-foreground">
						<Trans>New seeds each</Trans>
					</span>
					<ChatCardSegments
						label={t({ message: "New seeds each" })}
						options={[...new Set([...SEED_CHOICES, card.seeds])]
							.sort((a, b) => a - b)
							.map((count) => ({
								value: String(count),
								label: formatNumber(count),
							}))}
						value={String(seeds)}
						onChange={(value) => setSeeds(Number(value))}
					/>
					{flags.map((flag) => (
						<Fragment key={flag}>
							<label
								htmlFor={`${id}${flag}`}
								className="truncate font-mono text-muted-foreground text-xs"
							>
								{flag}
							</label>
							<Input
								id={`${id}${flag}`}
								className="h-7 max-w-40 tabular-nums"
								value={args[flag] ?? ""}
								onChange={(event) =>
									setArgs({ ...args, [flag]: event.target.value })
								}
							/>
						</Fragment>
					))}
				</div>
				{duration && (
					<dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 border-border border-t pt-2.5">
						<div>
							<dt className="text-muted-foreground text-xs">
								<Trans>Done in about</Trans>
							</dt>
							<dd className="font-medium">
								{formatNumber(...runTime(duration.doneInMs))}
							</dd>
						</div>
						<div>
							<dt className="text-muted-foreground text-xs">
								<Trans>Total compute time</Trans>
							</dt>
							<dd className="font-medium">
								{formatNumber(...runTime(duration.computeMs))}
							</dd>
						</div>
					</dl>
				)}
			</div>
		</ChatCardFrame>
	);
}
