import { providerRunUrl } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@superset/ui/tabs";
import type { ReactNode } from "react";
import { LuArrowUpRight, LuWrench } from "react-icons/lu";
import { useWindowChromeEnabled } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";
import type { RunWait } from "../../../../hooks/useRunWaits";
import { PROVIDER_NAMES } from "../../../../utils/providerNames";
import type { RunCost } from "../../../../utils/runCost";
import { isContactLost } from "../../../../utils/runPlace";
import { PaneBody } from "../../../components/PaneBody";
import { RetryNote } from "../../../components/RetryNote";
import { RunProgressChart } from "../../../components/RunProgressChart";
import { RunStatusGlyph } from "../../../components/RunStatusGlyph";
import { TrainingPaneHeader } from "../../../components/TrainingPaneHeader";
import { PANE_TAB } from "../../../constants";
import { useRunStatusLabel } from "../../../hooks/useRunStatusLabel";
import type { RunRecord } from "../../../types";
import { fitSignal, lossCurves } from "../../../utils/lossCurves";
import { runFailure } from "../../../utils/runFailure";
import { headlineMetric } from "../../../utils/runMetrics";
import type { Relaunch } from "../../hooks/useRelaunchRun";
import { LostContactNote } from "./components/LostContactNote";
import { MissingMetrics } from "./components/MissingMetrics";
import { RunCheckpoints } from "./components/RunCheckpoints";
import { RunDataRows } from "./components/RunDataRows";
import { RunFacts } from "./components/RunFacts";
import { RunFitNote } from "./components/RunFitNote";
import { RunHints } from "./components/RunHints";
import { RunMenu, type RunMenuLabels } from "./components/RunMenu";
import { type RunNoteKey, RunNotes } from "./components/RunNotes";
import { RunOutput } from "./components/RunOutput";
import { RunResults } from "./components/RunResults";
import { RunSetup } from "./components/RunSetup";
import { RunStatusNote } from "./components/RunStatusNote";
import { RunVerdict } from "./components/RunVerdict";

export interface RunRecordViewProps {
	run: RunRecord;
	projectName: string | null;
	/** Set for a run that trains somewhere else. */
	placeName?: string | null;
	/** Set for a run on a rented GPU. */
	cost?: RunCost | null;
	/** The best earlier value of each metric. */
	previousBests?: Readonly<Record<string, number | null>>;
	isRepeated?: boolean;
	wait?: RunWait;
	waitAction?: ReactNode;
	now: number;
	isCanceling: boolean;
	labels?: RunMenuLabels;
	/** What is on screen is old, and Anvil is asking again. */
	isRetrying?: boolean;
	isRelaunching: boolean;
	isAskingAgent: boolean;
	isSavingNote: boolean;
	onBack: () => void;
	onCancel: () => void;
	/** Cancels a run whose machine does not answer, without the machine. */
	onGiveUp?: () => void;
	onRelaunch: (request: Relaunch) => void;
	/** Opens a new run that starts from the settings of this one. */
	onChange?: () => void;
	onAskAgent: () => void;
	onSaveNote: (key: RunNoteKey, text: string) => Promise<unknown>;
	/** Without a name, opens the folder of the run. */
	onOpenFolder: (checkpoint?: string) => void;
	/** Makes a branch with the code of the run. */
	onCreateBranch?: () => void;
	/** Makes a folder that shows how the run was made. */
	onExport?: () => void;
	/** Sends the same folder, with a model, to the person's own account. */
	onUpload?: () => void;
	onDelete: (checkpoint?: string) => void;
	onKeep?: (checkpoint: string, keep: boolean) => void;
	/** What changed since an earlier run. Without it, there is no Code tab. */
	code?: ReactNode;
	/** Opens the agent pane. */
	agentToggle?: ReactNode;
	children?: ReactNode;
}

export function RunRecordView({
	run,
	projectName,
	placeName = null,
	cost = null,
	previousBests = {},
	isRepeated = false,
	wait,
	waitAction,
	now,
	isCanceling,
	isRetrying = false,
	isRelaunching,
	isAskingAgent,
	isSavingNote,
	onBack,
	onCancel,
	onGiveUp,
	onRelaunch,
	onChange,
	onAskAgent,
	onSaveNote,
	labels,
	onOpenFolder,
	onCreateBranch,
	onExport,
	onUpload,
	onDelete,
	onKeep,
	code,
	agentToggle,
	children,
}: RunRecordViewProps) {
	const { t } = useLingui();
	const { formatRelativeTime } = useFormat();
	const statusLabel = useRunStatusLabel();
	const isAlone = useWindowChromeEnabled();
	const { metrics, checkpoints } = run.artifacts;
	const samples = run.progress?.samples ?? [];
	const curves = lossCurves(samples);
	const fit = fitSignal(samples);
	const headline = headlineMetric(metrics);
	const canCancel = run.status === "queued" || run.status === "running";
	const isActive = canCancel || run.status === "canceling";
	const canResume =
		!isActive &&
		run.status !== "succeeded" &&
		run.stopReason !== "diverged" &&
		!run.provenance?.shared &&
		checkpoints.length > 0;
	const deployUrl =
		run.status === "succeeded" && checkpoints.length > 0
			? providerRunUrl(run.place, run.remoteId)
			: null;
	const provider =
		run.place?.kind === "provider" ? PROVIDER_NAMES[run.place.provider] : null;
	const showsOutputFirst =
		run.status === "failed" || (isActive && samples.length === 0);
	const lostSince = isContactLost(run) ? run.contactLostAt : null;
	const facts = [
		lostSince ? t`No answer` : statusLabel(run.status),
		run.finishedAt && formatRelativeTime(run.finishedAt, now),
		run.tags?.map((tag) => `#${tag}`).join(" "),
	].filter(Boolean);
	const output = (
		<RunOutput logTail={run.logTail} logTruncated={run.logTruncated} />
	);

	return (
		<div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
			<TrainingPaneHeader
				parent={
					isAlone ? (
						<button
							type="button"
							onClick={onBack}
							className="hover:text-foreground"
						>
							<Trans context="training section">Runs</Trans>
						</button>
					) : (
						projectName
					)
				}
				title={run.spec.name}
				actions={
					<>
						{canCancel && (
							<Button
								size="xs"
								variant="outline"
								onClick={onCancel}
								disabled={isCanceling}
							>
								<Trans>Cancel run</Trans>
							</Button>
						)}
						{run.status === "canceling" && lostSince && onGiveUp && (
							<Button
								size="xs"
								variant="outline"
								onClick={onGiveUp}
								disabled={isCanceling}
							>
								<Trans>Stop waiting</Trans>
							</Button>
						)}
						{canResume && (
							<Button
								size="xs"
								variant={run.status === "failed" ? "outline" : "default"}
								onClick={() => onRelaunch({ from: "checkpoint" })}
								disabled={isRelaunching}
							>
								<Trans>Resume</Trans>
							</Button>
						)}
						{deployUrl && (
							<Button asChild size="xs" variant="outline">
								<a href={deployUrl} target="_blank" rel="noreferrer">
									<Trans>Deploy on {provider}</Trans>
									<LuArrowUpRight aria-hidden />
								</a>
							</Button>
						)}
						{!isActive && (
							<Button
								size="xs"
								variant="outline"
								onClick={() => onRelaunch({ from: "start" })}
								disabled={isRelaunching}
							>
								<Trans>Run again</Trans>
							</Button>
						)}
						{run.status === "failed" && (
							<Button size="xs" onClick={onAskAgent} disabled={isAskingAgent}>
								<LuWrench aria-hidden />
								<Trans>Fix and rerun</Trans>
							</Button>
						)}
						<RunMenu
							canDelete={!isActive}
							labels={labels}
							onOpenFolder={() => onOpenFolder()}
							onCreateBranch={
								run.provenance?.snapshot && !run.provenance.shared
									? onCreateBranch
									: undefined
							}
							onExport={
								isActive || run.configuration?.recipe === "evaluation"
									? undefined
									: onExport
							}
							onUpload={
								isActive || run.configuration?.recipe === "evaluation"
									? undefined
									: onUpload
							}
							onDelete={() => onDelete()}
						/>
						{agentToggle}
					</>
				}
			/>
			{isRetrying && <RetryNote className="px-4 pt-2" />}
			<Tabs
				key={run.id}
				defaultValue="overview"
				className="min-h-0 flex-1 gap-0"
			>
				<div className="flex h-9 shrink-0 items-center gap-3 border-border border-b pr-4 pl-1.5">
					<TabsList className="h-auto gap-0.5 bg-transparent p-0">
						<TabsTrigger value="overview" className={PANE_TAB}>
							<Trans>Overview</Trans>
						</TabsTrigger>
						{checkpoints.length > 0 && (
							<TabsTrigger value="checkpoints" className={PANE_TAB}>
								<Trans>Checkpoints</Trans>
							</TabsTrigger>
						)}
						{code && (
							<TabsTrigger value="code" className={PANE_TAB}>
								<Trans context="tab with the source code of a run">Code</Trans>
							</TabsTrigger>
						)}
						<TabsTrigger value="output" className={PANE_TAB}>
							<Trans>Output</Trans>
						</TabsTrigger>
					</TabsList>
					<p className="ml-auto flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs tabular-nums">
						<span aria-hidden>
							<RunStatusGlyph status={run.status} isContactLost={!!lostSince} />
						</span>
						<span className="truncate">{facts.join(" · ")}</span>
					</p>
				</div>
				<TabsContent value="overview" className="flex min-h-0 flex-col">
					<PaneBody
						summary={
							<div className="space-y-4">
								{lostSince && (
									<LostContactNote since={lostSince} placeName={placeName} />
								)}
								<RunVerdict
									run={run}
									previousBest={
										headline ? (previousBests[headline.key] ?? null) : null
									}
									isRepeated={isRepeated}
								/>
								<RunStatusNote
									run={run}
									placeName={placeName}
									wait={wait}
									waitAction={waitAction}
								/>
								{run.startedAt !== null && (
									<RunFacts
										run={run}
										previousBests={previousBests}
										placeName={placeName}
										cost={cost}
										now={now}
									/>
								)}
								<RunNotes
									key={run.id}
									runId={run.id}
									hypothesis={run.hypothesis ?? null}
									conclusion={run.conclusion ?? null}
									isEnded={!isActive}
									isSaving={isSavingNote}
									onSave={onSaveNote}
								/>
								<RunHints run={run} onChange={onChange} />
							</div>
						}
						aside={
							<>
								<RunSetup
									run={run}
									projectName={projectName}
									placeName={placeName}
									cost={cost}
									isRelaunching={isRelaunching}
									onRepeatExactly={
										!isActive && run.provenance?.snapshot
											? () => onRelaunch({ from: "start", exact: true })
											: undefined
									}
									onNewSeed={
										isActive
											? undefined
											: () =>
													onRelaunch({
														from: "start",
														seed: (run.spec.seed ?? 0) + 1,
													})
									}
								/>
								{run.progress?.dataReport && (
									<RunDataRows report={run.progress.dataReport} />
								)}
							</>
						}
					>
						{samples.length > 0 && (
							<RunProgressChart
								live={isActive && !lostSince}
								best={
									fit?.kind === "overfitting"
										? { series: 1, metric: "loss", step: fit.bestStep }
										: undefined
								}
								series={
									curves
										? [
												{ name: t`Training loss`, samples: curves.training },
												{
													name: t`Validation loss`,
													samples: curves.validation,
												},
											]
										: [{ name: run.spec.name, samples }]
								}
							>
								<RunFitNote samples={samples} />
							</RunProgressChart>
						)}
						{showsOutputFirst && output}
						{metrics && Object.keys(metrics).length > 0 && (
							<RunResults
								metrics={metrics}
								previousBests={previousBests}
								shared={run.provenance?.shared?.metrics}
							/>
						)}
						{run.status === "succeeded" &&
							!Object.keys(metrics ?? {}).length &&
							!samples.length && <MissingMetrics />}
						{children}
					</PaneBody>
				</TabsContent>
				<TabsContent value="checkpoints" className="flex min-h-0 flex-col">
					<PaneBody>
						<RunCheckpoints
							run={run}
							isActive={isActive}
							onOpenFolder={onOpenFolder}
							onResume={(checkpoint) =>
								onRelaunch({ from: "checkpoint", checkpoint })
							}
							onDelete={onDelete}
							onKeep={onKeep}
						/>
					</PaneBody>
				</TabsContent>
				<TabsContent value="code" className="flex min-h-0 flex-col">
					{code}
				</TabsContent>
				<TabsContent
					value="output"
					className="flex min-h-0 flex-col px-4 pt-4 pb-4"
				>
					<RunOutput
						fill
						fileName={`${run.spec.name}.log`}
						errorLine={
							run.status === "failed"
								? runFailure(run.logTail, run.exitCode).line
								: null
						}
						logTail={run.logTail}
						logTruncated={run.logTruncated}
					/>
				</TabsContent>
			</Tabs>
		</div>
	);
}
