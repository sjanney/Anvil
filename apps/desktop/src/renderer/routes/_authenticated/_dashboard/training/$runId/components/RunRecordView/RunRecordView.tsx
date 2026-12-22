import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import { LuBot, LuChevronRight, LuPackage } from "react-icons/lu";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { RecordLayout } from "renderer/routes/_authenticated/_dashboard/components/RecordLayout";
import { RecordSection } from "renderer/routes/_authenticated/_dashboard/components/RecordSection";
import { AnvilRunDelta } from "../../../../components/AnvilRunDelta";
import { AnvilRunFailure } from "../../../../components/AnvilRunFailure";
import { RunProgressChart } from "../../../components/RunProgressChart";
import type { RunRecord } from "../../../types";
import { headlineMetric, metricLabel } from "../../../utils/runMetrics";
import { RunOutput } from "./components/RunOutput";
import { RunRecordSide } from "./components/RunRecordSide";

const COMPACT_FROM = 1_000_000;

export interface RunRecordViewProps {
	run: RunRecord;
	projectName: string | null;
	previousBest?: number | null;
	now: number;
	isCanceling: boolean;
	isRelaunching: boolean;
	isAskingAgent: boolean;
	onBack: () => void;
	onCancel: () => void;
	onResume: () => void;
	onRunAgain: () => void;
	onAskAgent: () => void;
}

export function RunRecordView({
	run,
	projectName,
	previousBest = null,
	now,
	isCanceling,
	isRelaunching,
	isAskingAgent,
	onBack,
	onCancel,
	onResume,
	onRunAgain,
	onAskAgent,
}: RunRecordViewProps) {
	const { formatNumber } = useFormat();
	const command = [run.spec.command, ...run.spec.args].join(" ");
	const headline = headlineMetric(run.artifacts.metrics);
	const metrics = Object.entries(run.artifacts.metrics ?? {}).toSorted(
		([a], [b]) => Number(b === headline?.key) - Number(a === headline?.key),
	);
	const checkpoints = new Map(
		run.progress?.checkpoints.map((entry) => [entry.name, entry]),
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
					{!isActive && (
						<Button
							size="sm"
							variant={
								canResume && run.status !== "failed" ? "default" : "outline"
							}
							onClick={canResume ? onResume : onRunAgain}
							disabled={isRelaunching}
						>
							{canResume ? <Trans>Resume</Trans> : <Trans>Run again</Trans>}
						</Button>
					)}
				</>
			}
			sideTitle={<Trans>Properties</Trans>}
			side={<RunRecordSide run={run} projectName={projectName} now={now} />}
		>
			<h1 className="m-0 break-words font-medium text-[1.875rem] leading-tight tracking-tight">
				{run.spec.name}
			</h1>

			{run.status === "failed" && (
				<div className="mt-4 rounded-xl border border-destructive/30 px-4 py-3.5">
					<AnvilRunFailure
						logTail={run.logTail}
						exitCode={run.exitCode}
						stopReason={run.stopReason}
					/>
				</div>
			)}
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
									{formatNumber(value, {
										maximumSignificantDigits: 4,
										notation:
											Math.abs(value) >= COMPACT_FROM ? "compact" : "standard",
									})}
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

			{run.artifacts.checkpoints.length > 0 && (
				<RecordSection
					title={<Trans>Checkpoints</Trans>}
					className="mt-6 max-w-none"
				>
					<ul className="divide-y divide-border rounded-lg border border-border">
						{run.artifacts.checkpoints.map((name) => (
							<li
								key={name}
								className="flex min-w-0 flex-wrap items-center gap-2.5 px-3.5 py-2 text-sm motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-300"
							>
								<LuPackage className="size-3.5 shrink-0 text-muted-foreground" />
								<span className="min-w-0 flex-1 cursor-text select-text truncate text-sm">
									{name}
								</span>
								{name === "bigram.json" && run.status === "succeeded" && (
									<div className="flex flex-wrap gap-1">
										<Button type="button" asChild variant="ghost" size="sm">
											<Link
												to="/training/playground"
												search={{
													model: "anvil/tiny-text",
													checkpointRunId: run.id,
												}}
											>
												<Trans>Playground</Trans>
											</Link>
										</Button>
										<Button type="button" asChild variant="ghost" size="sm">
											<Link
												to="/training/evals"
												search={{
													model: "anvil/tiny-text",
													checkpointRunId: run.id,
													projectId: run.projectId,
												}}
											>
												<Trans>Run eval</Trans>
											</Link>
										</Button>
									</div>
								)}
								<span className="ml-auto shrink-0 text-muted-foreground text-xs">
									{checkpoints.get(name)?.sizeBytes != null
										? formatNumber(checkpoints.get(name)?.sizeBytes ?? 0, {
												style: "unit",
												unit: "byte",
												unitDisplay: "short",
											})
										: null}
								</span>
							</li>
						))}
					</ul>
				</RecordSection>
			)}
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
