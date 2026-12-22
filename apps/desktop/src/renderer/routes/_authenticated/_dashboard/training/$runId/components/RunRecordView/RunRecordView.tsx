import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { LuBot, LuChevronRight } from "react-icons/lu";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { RecordLayout } from "renderer/routes/_authenticated/_dashboard/components/RecordLayout";
import { RecordSection } from "renderer/routes/_authenticated/_dashboard/components/RecordSection";
import { AnvilRunDelta } from "../../../../components/AnvilRunDelta";
import type { RunWait } from "../../../../hooks/useRunWaits";
import { RunProgressChart } from "../../../components/RunProgressChart";
import type { RunRecord } from "../../../types";
import {
	headlineMetric,
	metricFormat,
	metricLabel,
} from "../../../utils/runMetrics";
import { MissingMetrics } from "./components/MissingMetrics";
import { RunCheckpoints } from "./components/RunCheckpoints";
import { RunMenu } from "./components/RunMenu";
import { RunOutput } from "./components/RunOutput";
import { RunRecordSide } from "./components/RunRecordSide";
import { RunStatusNote } from "./components/RunStatusNote";

export interface RunRecordViewProps {
	run: RunRecord;
	projectName: string | null;
	previousBest?: number | null;
	wait?: RunWait;
	waitAction?: ReactNode;
	now: number;
	isCanceling: boolean;
	isRelaunching: boolean;
	isAskingAgent: boolean;
	onBack: () => void;
	onCancel: () => void;
	onResume: () => void;
	onRunAgain: () => void;
	onAskAgent: () => void;
	/** Without a name, opens the folder of the run. */
	onOpenFolder: (checkpoint?: string) => void;
	onDelete: (checkpoint?: string) => void;
	children?: ReactNode;
}

export function RunRecordView({
	run,
	projectName,
	previousBest = null,
	wait,
	waitAction,
	now,
	isCanceling,
	isRelaunching,
	isAskingAgent,
	onBack,
	onCancel,
	onResume,
	onRunAgain,
	onAskAgent,
	onOpenFolder,
	onDelete,
	children,
}: RunRecordViewProps) {
	const { formatNumber } = useFormat();
	const command = [run.spec.command, ...run.spec.args].join(" ");
	const headline = headlineMetric(run.artifacts.metrics);
	const metrics = Object.entries(run.artifacts.metrics ?? {}).toSorted(
		([a], [b]) => Number(b === headline?.key) - Number(a === headline?.key),
	);
	const canCancel = run.status === "queued" || run.status === "running";
	const isActive = canCancel || run.status === "canceling";
	const canResume =
		!isActive &&
		run.status !== "succeeded" &&
		run.stopReason !== "diverged" &&
		run.artifacts.checkpoints.length > 0;

	return (
		<RecordLayout
			header={
				<>
					<button
						type="button"
						onClick={onBack}
						className="text-muted-foreground hover:text-foreground"
					>
						<Trans context="training section">Runs</Trans>
					</button>
					<LuChevronRight className="size-3 text-muted-foreground" />
					<span className="min-w-0 truncate">{run.spec.name}</span>
				</>
			}
			sideActions={
				<>
					<Button
						size="sm"
						variant={run.status === "failed" ? "default" : "outline"}
						onClick={onAskAgent}
						disabled={isAskingAgent}
					>
						<LuBot className="size-3.5" />
						{run.status === "failed" ? (
							<Trans>Fix and rerun</Trans>
						) : (
							<Trans>Ask agent</Trans>
						)}
					</Button>
					{canCancel && (
						<Button
							size="sm"
							variant="outline"
							onClick={onCancel}
							disabled={isCanceling}
						>
							<Trans>Cancel run</Trans>
						</Button>
					)}
					{canResume && (
						<Button
							size="sm"
							variant={run.status === "failed" ? "outline" : "default"}
							onClick={onResume}
							disabled={isRelaunching}
						>
							<Trans>Resume</Trans>
						</Button>
					)}
					{!isActive && (
						<Button
							size="sm"
							variant="outline"
							onClick={onRunAgain}
							disabled={isRelaunching}
						>
							<Trans>Run again</Trans>
						</Button>
					)}
					<RunMenu
						canDelete={!isActive}
						onOpenFolder={() => onOpenFolder()}
						onDelete={() => onDelete()}
					/>
				</>
			}
			sideTitle={<Trans>Properties</Trans>}
			side={<RunRecordSide run={run} projectName={projectName} now={now} />}
		>
			<h1 className="m-0 break-words font-medium text-[1.875rem] leading-tight tracking-tight">
				{run.spec.name}
			</h1>

			<RunStatusNote run={run} wait={wait} waitAction={waitAction} />
			{run.progress?.samples.length ? (
				<div className="mt-4">
					<RunProgressChart
						live={isActive}
						series={[{ name: run.spec.name, samples: run.progress.samples }]}
					/>
				</div>
			) : null}
			{metrics.length > 0 && (
				<RecordSection
					title={<Trans>Results</Trans>}
					className="mt-6 max-w-none"
				>
					<dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-3">
						{metrics.map(([key, value], index) => (
							<div
								key={key}
								className="flex min-w-0 flex-col rounded-lg border border-border bg-card px-4 py-3.5 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:fill-mode-both motion-safe:duration-300"
								style={{
									animationDelay: `${Math.min(index, 7) * 40}ms`,
								}}
							>
								<dt
									className="truncate text-muted-foreground text-xs"
									title={key}
								>
									{metricLabel(key)}
								</dt>
								<dd
									className="mt-1 truncate font-medium text-2xl tabular-nums leading-tight"
									title={formatNumber(value)}
								>
									{formatNumber(value, metricFormat(key, value))}
								</dd>
								{key === headline?.key && (
									<dd>
										<AnvilRunDelta
											metric={headline}
											previousBest={previousBest}
										/>
									</dd>
								)}
							</div>
						))}
					</dl>
				</RecordSection>
			)}

			{run.status === "succeeded" &&
				metrics.length === 0 &&
				!run.progress?.samples.length && <MissingMetrics />}
			{children}
			<RunCheckpoints
				run={run}
				isActive={isActive}
				onOpenFolder={onOpenFolder}
				onDelete={onDelete}
			/>
			<AnvilDisclosure
				label={<Trans>Output</Trans>}
				defaultOpen={run.status === "failed" || isActive}
				className="mt-5 rounded-xl border border-border bg-card px-4 py-3"
				triggerClassName="w-full font-medium text-sm"
			>
				<div className="pt-3">
					<AnvilDisclosure
						label={<Trans>Command</Trans>}
						className="mb-3 text-muted-foreground text-xs"
					>
						<p className="mt-2 select-text whitespace-pre-wrap break-words font-mono">
							{command}
						</p>
					</AnvilDisclosure>
					<RunOutput logTail={run.logTail} logTruncated={run.logTruncated} />
				</div>
			</AnvilDisclosure>
		</RecordLayout>
	);
}
