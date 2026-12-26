import type {
	ExperimentResults,
	ExperimentStatus,
	RunMetricSample,
	RunStatus,
} from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Progress } from "@superset/ui/progress";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { LuBot, LuFileText, LuPlay } from "react-icons/lu";
import { ExperimentStatusBadge } from "../../../../components/ExperimentStatusBadge";
import { PaneBody } from "../../../../components/PaneBody";
import { PaneFacts } from "../../../../components/PaneFacts";
import { PaneSection } from "../../../../components/PaneSection";
import { RunProgressChart } from "../../../../components/RunProgressChart";
import { RunStatusGlyph } from "../../../../components/RunStatusGlyph";
import { TrainingPaneHeader } from "../../../../components/TrainingPaneHeader";
import { ROW_RULE, RUN_COLORS } from "../../../../constants";
import { distinctNames } from "../../../../utils/distinctNames";
import { metricChange } from "../../../../utils/metricChange";
import { metricFormat, metricLabel } from "../../../../utils/runMetrics";
import { ExperimentVerdict } from "./components/ExperimentVerdict";
import { SeedStrip } from "./components/SeedStrip";

const MINUTE_MS = 60_000;

export interface ExperimentRecord {
	id: string;
	goal: string;
	metric: string;
	direction: "min" | "max";
	target: number | null;
	/** The saved test set that scores the runs. Absent from an older host. */
	testSet?: string | null;
	maxRuns: number;
	maxMinutes: number;
	status: ExperimentStatus;
	conclusion: string | null;
	budget: { runsLeft: number; msLeft: number };
	results: ExperimentResults;
	runs: {
		id: string;
		name: string;
		seed: number | null;
		status: RunStatus;
		value: number | null;
		hypothesis: string | null;
		conclusion: string | null;
	}[];
}

export function ExperimentRecordView({
	experiment,
	curves,
	isStopping,
	isAskingAgent,
	isSavingReport = false,
	onBack,
	onStop,
	onSaveReport,
	onAskAgent,
	onRepeatSeeds,
	onOpenRun,
	onCompare,
	agentToggle,
}: {
	experiment: ExperimentRecord;
	/** The metrics of each run while it trained, by run id. */
	curves?: ReadonlyMap<string, RunMetricSample[]>;
	isStopping: boolean;
	isAskingAgent: boolean;
	isSavingReport?: boolean;
	onBack: () => void;
	onStop: () => void;
	/** Writes the report of the experiment, and shows where. */
	onSaveReport?: () => void;
	onAskAgent: () => void;
	onRepeatSeeds: () => void;
	onOpenRun: (runId: string) => void;
	onCompare: (runIds: string[]) => void;
	/** Opens the agent pane. */
	agentToggle?: ReactNode;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const { budget, results, runs, testSet } = experiment;
	const isActive = experiment.status === "active";
	const number = (value: number) =>
		formatNumber(value, metricFormat(experiment.metric, value));
	const names = new Map(runs.map(({ id, name }) => [id, name]));
	const usedRuns = experiment.maxRuns - budget.runsLeft;
	const usedMinutes = Math.ceil(
		experiment.maxMinutes - budget.msLeft / MINUTE_MS,
	);
	const values = new Map(runs.map(({ id, value }) => [id, value]));
	const setups = results.candidates.map((candidate, index) => ({
		...candidate,
		id: candidate.runIds[0] ?? "",
		color: RUN_COLORS[index % RUN_COLORS.length] ?? "currentColor",
		values: candidate.runIds.flatMap((id) => values.get(id) ?? []),
	}));
	const setupNames = distinctNames(setups.map(({ id }) => names.get(id) ?? ""));
	const scale = [
		...setups.flatMap((setup) => setup.values),
		...(experiment.target === null ? [] : [experiment.target]),
	];
	const domain: [number, number] = [Math.min(...scale), Math.max(...scale)];
	const series = setups.map(({ id }, index) => ({
		name: setupNames[index] ?? "",
		samples: curves?.get(id) ?? [],
	}));
	const needsSeeds =
		isActive &&
		results.verdict === "unproven" &&
		(setups.some(({ seeds }) => seeds < 2) || !!results.seedsNeeded);
	const { best, baseline } = results;
	const change =
		best && baseline && best !== baseline
			? metricChange(experiment.metric, best.mean, baseline.mean)
			: null;
	const bars = [
		{
			key: "runs",
			label: <Trans context="training section">Runs</Trans>,
			used: usedRuns,
			total: experiment.maxRuns,
			text: `${formatNumber(usedRuns)} / ${formatNumber(experiment.maxRuns)}`,
		},
		{
			key: "minutes",
			label: <Trans>Training minutes</Trans>,
			used: usedMinutes,
			total: experiment.maxMinutes,
			text: `${formatNumber(usedMinutes)} / ${formatNumber(experiment.maxMinutes)}`,
		},
	];

	return (
		<div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
			<TrainingPaneHeader
				parent={
					<button
						type="button"
						onClick={onBack}
						className="hover:text-foreground"
					>
						<Trans>Experiments</Trans>
					</button>
				}
				title={experiment.goal}
				actions={
					<>
						{onSaveReport && (
							<Button
								size="xs"
								variant="outline"
								onClick={onSaveReport}
								disabled={isSavingReport}
							>
								<LuFileText aria-hidden />
								<Trans>Save report</Trans>
							</Button>
						)}
						{isActive && (
							<Button
								size="xs"
								variant="outline"
								onClick={onStop}
								disabled={isStopping}
							>
								<Trans>Stop experiment</Trans>
							</Button>
						)}
						{!needsSeeds && (
							<Button size="xs" onClick={onAskAgent} disabled={isAskingAgent}>
								<LuBot aria-hidden />
								{isActive ? (
									<Trans>Continue with an agent</Trans>
								) : (
									<Trans>Ask agent</Trans>
								)}
							</Button>
						)}
						{agentToggle}
					</>
				}
			/>
			<PaneBody
				summary={
					<div className="space-y-4">
						<ExperimentVerdict
							metricKey={experiment.metric}
							results={results}
							bestName={setupNames[0]}
							target={experiment.target}
							direction={experiment.direction}
							action={
								needsSeeds ? (
									<Button
										size="xs"
										onClick={onRepeatSeeds}
										disabled={isAskingAgent}
									>
										<LuPlay aria-hidden />
										<Trans>Run more seeds</Trans>
									</Button>
								) : (
									!isActive && (
										<ExperimentStatusBadge status={experiment.status} />
									)
								)
							}
						/>
						{best && (
							<PaneFacts
								facts={[
									{
										key: "best",
										isMain: true,
										label: metricLabel(experiment.metric),
										value: number(best.mean),
										note: change?.change
											? formatNumber(change.change, change.format)
											: null,
										isGood: change?.isBetter,
									},
									{
										key: "target",
										label: <Trans context="value to reach">Target</Trans>,
										value:
											experiment.target === null
												? null
												: number(experiment.target),
									},
									{
										key: "seeds",
										label: <Trans>Seeds</Trans>,
										value: formatNumber(best.seeds),
									},
								]}
							/>
						)}
						{testSet && (
							<p className="text-muted-foreground">
								<Trans>
									The test set {testSet} scores a checkpoint of each run.
								</Trans>
							</p>
						)}
						{experiment.conclusion && (
							<p className="select-text whitespace-pre-wrap border-border border-t pt-2.5">
								{experiment.conclusion}
							</p>
						)}
					</div>
				}
				aside={
					<PaneSection title={<Trans>Budget</Trans>}>
						<dl className="space-y-2.5 py-0.5">
							{bars.map(({ key, label, used, total, text }) => (
								<div key={key} className="space-y-1.5">
									<div className="flex justify-between gap-3">
										<dt className="truncate text-muted-foreground">{label}</dt>
										<dd className="shrink-0 tabular-nums">{text}</dd>
									</div>
									<Progress
										aria-hidden
										value={Math.min(100, (used / total) * 100)}
										className="h-1"
									/>
								</div>
							))}
						</dl>
					</PaneSection>
				}
			>
				{series.some(({ samples }) => samples.length > 0) && (
					<RunProgressChart series={series} />
				)}
				{setups.length > 0 && (
					<PaneSection title={<Trans>Results by setup</Trans>}>
						<table className="w-full table-fixed">
							<thead className="text-muted-foreground text-xs">
								<tr>
									<th scope="col" className="h-7 w-2/5 text-left font-normal">
										<Trans>Setup</Trans>
									</th>
									<th scope="col" className="text-right font-normal">
										<Trans>Average</Trans>
									</th>
									<th scope="col" className="w-1/3 pl-6 text-left font-normal">
										<Trans>Each seed</Trans>
									</th>
									<th scope="col" className="text-right font-normal">
										<Trans>Seeds</Trans>
									</th>
								</tr>
							</thead>
							<tbody>
								{setups.map((setup, index) => (
									<tr key={setup.id} className="border-border border-t">
										<td className="h-9">
											<button
												type="button"
												title={names.get(setup.id)}
												className="flex max-w-full items-center gap-2 text-left hover:underline"
												onClick={() =>
													setup.runIds.length > 1
														? onCompare(setup.runIds)
														: onOpenRun(setup.id)
												}
											>
												<span
													aria-hidden
													className="size-2 shrink-0 rounded-[2px]"
													style={{ backgroundColor: setup.color }}
												/>
												<span className="truncate">{setupNames[index]}</span>
												{setup.id === results.baseline?.runIds[0] && (
													<span className="shrink-0 text-muted-foreground">
														<Trans context="starting point of an experiment">
															baseline
														</Trans>
													</span>
												)}
											</button>
										</td>
										<td
											className={cn(
												"text-right tabular-nums",
												index === 0 && "font-medium",
											)}
										>
											{number(setup.mean)}
										</td>
										<td className="pl-6">
											<SeedStrip
												metricKey={experiment.metric}
												values={setup.values}
												target={experiment.target}
												domain={domain}
												color={setup.color}
											/>
										</td>
										<td className="text-right tabular-nums">
											{formatNumber(setup.seeds)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</PaneSection>
				)}
				<PaneSection
					flush
					title={<Trans context="training section">Runs</Trans>}
				>
					{runs.length === 0 ? (
						<p className="px-3 py-2 text-muted-foreground">
							<Trans>No runs yet</Trans>
						</p>
					) : (
						<ul>
							{runs.map((run) => (
								<li key={run.id} className={ROW_RULE}>
									<button
										type="button"
										onClick={() => onOpenRun(run.id)}
										className="flex w-full min-w-0 items-start gap-2.5 px-3 py-2 text-left hover:bg-fill-hover focus-visible:outline focus-visible:-outline-offset-2"
									>
										<RunStatusGlyph status={run.status} className="mt-0.5" />
										<span className="min-w-0 flex-1">
											<span className="block truncate">
												{run.name}
												{run.seed !== null && (
													<span className="ml-1.5 text-muted-foreground tabular-nums">
														{t`seed ${formatNumber(run.seed)}`}
													</span>
												)}
											</span>
											{run.hypothesis && (
												<span className="block text-muted-foreground text-xs">
													{run.hypothesis}
												</span>
											)}
											{run.conclusion && (
												<span className="block text-xs">{run.conclusion}</span>
											)}
										</span>
										{run.value !== null && (
											<span className="shrink-0 tabular-nums">
												{number(run.value)}
											</span>
										)}
									</button>
								</li>
							))}
						</ul>
					)}
				</PaneSection>
			</PaneBody>
		</div>
	);
}
