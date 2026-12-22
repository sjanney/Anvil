import type {
	ExperimentResults,
	ExperimentStatus,
	RunStatus,
} from "@anvil/core";
import { Plural, Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Progress } from "@superset/ui/progress";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@superset/ui/table";
import { LuBot, LuChevronRight } from "react-icons/lu";
import { AnvilRunStatusBadge } from "../../../../../components/AnvilRunStatusBadge";
import { DATA_TABLE_HEAD_CELL } from "../../../../../components/DataTableHeader";
import { PageHeader } from "../../../../../components/PageHeader";
import { ExperimentStatusBadge } from "../../../../components/ExperimentStatusBadge";
import { metricFormat } from "../../../../utils/runMetrics";
import { ExperimentVerdict } from "./components/ExperimentVerdict";

const MINUTE_MS = 60_000;

export interface ExperimentRecord {
	id: string;
	goal: string;
	metric: string;
	direction: "min" | "max";
	target: number | null;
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
	isStopping,
	isAskingAgent,
	onBack,
	onStop,
	onAskAgent,
	onOpenRun,
	onCompare,
}: {
	experiment: ExperimentRecord;
	isStopping: boolean;
	isAskingAgent: boolean;
	onBack: () => void;
	onStop: () => void;
	onAskAgent: () => void;
	onOpenRun: (runId: string) => void;
	onCompare: (runIds: string[]) => void;
}) {
	const { formatNumber } = useFormat();
	const { budget, results, runs } = experiment;
	const isActive = experiment.status === "active";
	const number = (value: number) =>
		formatNumber(value, metricFormat(experiment.metric, value));
	const names = new Map(runs.map(({ id, name }) => [id, name]));
	const usedRuns = experiment.maxRuns - budget.runsLeft;
	const usedMinutes = Math.ceil(
		experiment.maxMinutes - budget.msLeft / MINUTE_MS,
	);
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
		<div className="flex h-full w-full flex-1 flex-col overflow-hidden">
			<PageHeader
				start={
					<span className="flex min-w-0 items-center gap-2 text-[13px]">
						<button
							type="button"
							onClick={onBack}
							className="text-muted-foreground hover:text-foreground"
						>
							<Trans>Experiments</Trans>
						</button>
						<LuChevronRight className="size-3 text-muted-foreground" />
						<span className="truncate">{experiment.goal}</span>
					</span>
				}
			/>
			<main className="@container min-h-0 flex-1 overflow-y-auto">
				<div className="anvil-page max-w-5xl space-y-6 pt-6 pb-10">
					<header className="flex flex-wrap items-start justify-between gap-4">
						<div className="min-w-0 flex-1 basis-80 space-y-2">
							<ExperimentStatusBadge status={experiment.status} />
							<h1 className="break-words font-medium text-2xl leading-tight tracking-tight">
								{experiment.goal}
							</h1>
						</div>
						<div className="flex flex-wrap gap-2">
							{isActive && (
								<Button
									size="sm"
									variant="outline"
									onClick={onStop}
									disabled={isStopping}
								>
									<Trans>Stop experiment</Trans>
								</Button>
							)}
							<Button size="sm" onClick={onAskAgent} disabled={isAskingAgent}>
								<LuBot aria-hidden className="size-3.5" />
								{isActive ? (
									<Trans>Continue with an agent</Trans>
								) : (
									<Trans>Ask agent</Trans>
								)}
							</Button>
						</div>
					</header>
					<ExperimentVerdict
						metricKey={experiment.metric}
						results={results}
						bestName={names.get(results.best?.runIds[0] ?? "")}
						target={experiment.target}
						direction={experiment.direction}
					/>
					{experiment.conclusion && (
						<section className="space-y-1">
							<h2 className="font-medium text-base">
								<Trans>Conclusion</Trans>
							</h2>
							<p className="max-w-prose select-text whitespace-pre-wrap text-sm">
								{experiment.conclusion}
							</p>
						</section>
					)}
					<dl className="grid gap-3 @min-[520px]:grid-cols-2">
						{bars.map(({ key, label, used, total, text }) => (
							<div
								key={key}
								className="rounded-xl border border-border bg-card px-4 py-3"
							>
								<dt className="flex justify-between gap-2 text-sm">
									<span className="text-muted-foreground">{label}</span>
									<span className="tabular-nums">{text}</span>
								</dt>
								<dd>
									<Progress
										aria-hidden
										value={Math.min(100, (used / total) * 100)}
										className="mt-2.5 h-1.5"
									/>
								</dd>
							</div>
						))}
					</dl>
					{results.candidates.length > 0 && (
						<section className="space-y-2.5">
							<h2 className="font-medium text-base">
								<Trans>Results by setup</Trans>
							</h2>
							<div className="overflow-hidden rounded-xl border border-border bg-card">
								<Table>
									<TableHeader>
										<TableRow className="bg-muted/35 hover:bg-muted/35">
											<TableHead className={`${DATA_TABLE_HEAD_CELL} pl-4`}>
												<Trans>Setup</Trans>
											</TableHead>
											<TableHead className={DATA_TABLE_HEAD_CELL}>
												<Trans>Average</Trans>
											</TableHead>
											<TableHead className={DATA_TABLE_HEAD_CELL}>
												<Trans>Best to worst</Trans>
											</TableHead>
											<TableHead className={`${DATA_TABLE_HEAD_CELL} pr-4`}>
												<Trans>Seeds</Trans>
											</TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{results.candidates.map((candidate) => (
											<TableRow
												key={candidate.runIds[0]}
												className="border-border/50"
											>
												<TableCell className="max-w-72 py-2.5 pl-4">
													<button
														type="button"
														className="block max-w-full truncate text-left font-medium hover:underline"
														onClick={() =>
															candidate.runIds.length > 1
																? onCompare(candidate.runIds)
																: onOpenRun(candidate.runIds[0] ?? "")
														}
													>
														{names.get(candidate.runIds[0] ?? "")}
													</button>
													{candidate.runIds[0] ===
														results.baseline?.runIds[0] && (
														<span className="text-muted-foreground text-xs">
															<Trans>Baseline</Trans>
														</span>
													)}
												</TableCell>
												<TableCell className="py-2.5 tabular-nums">
													{number(candidate.mean)}
												</TableCell>
												<TableCell className="py-2.5 text-muted-foreground tabular-nums">
													{candidate.best === candidate.worst
														? "—"
														: `${number(candidate.best)} – ${number(candidate.worst)}`}
												</TableCell>
												<TableCell className="py-2.5 pr-4 tabular-nums">
													{formatNumber(candidate.seeds)}
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
							</div>
						</section>
					)}
					<section className="space-y-2.5">
						<h2 className="font-medium text-base">
							<Trans context="training section">Runs</Trans>
						</h2>
						{runs.length === 0 ? (
							<p className="rounded-xl border border-border bg-card px-4 py-3 text-muted-foreground text-sm">
								<Trans>No runs yet</Trans>
							</p>
						) : (
							<ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
								{runs.map((run) => (
									<li key={run.id}>
										<button
											type="button"
											onClick={() => onOpenRun(run.id)}
											className="flex w-full min-w-0 items-baseline gap-4 px-4 py-3 text-left hover:bg-fill-hover focus-visible:outline focus-visible:-outline-offset-2"
										>
											<span className="min-w-0 flex-1 space-y-0.5">
												<span className="block truncate font-medium text-sm">
													{run.name}
												</span>
												{run.hypothesis && (
													<span className="block text-muted-foreground text-xs">
														{run.hypothesis}
													</span>
												)}
												{run.conclusion && (
													<span className="block text-xs">
														{run.conclusion}
													</span>
												)}
											</span>
											{run.seed !== null && (
												<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
													<Trans>Seed {formatNumber(run.seed)}</Trans>
												</span>
											)}
											{run.value !== null && (
												<span className="shrink-0 font-medium text-sm tabular-nums">
													{number(run.value)}
												</span>
											)}
											<AnvilRunStatusBadge
												status={run.status}
												className="shrink-0"
											/>
										</button>
									</li>
								))}
							</ul>
						)}
						{runs.length > 0 && (
							<p className="text-muted-foreground text-xs">
								<Plural value={runs.length} one="# run" other="# runs" />
							</p>
						)}
					</section>
				</div>
			</main>
		</div>
	);
}
