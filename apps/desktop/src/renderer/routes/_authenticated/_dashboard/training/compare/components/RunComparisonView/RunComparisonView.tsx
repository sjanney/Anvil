import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { LuBot, LuCheck, LuChevronRight } from "react-icons/lu";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { useGpuLabel } from "renderer/routes/_authenticated/_dashboard/hooks/useGpuLabel";
import { RunProgressChart } from "../../../components/RunProgressChart";
import type { RunRecord } from "../../../types";
import { bestRunByMetric } from "../../../utils/bestRunByMetric";
import { runArguments } from "../../../utils/runArguments";
import { metricFormat, metricLabel } from "../../../utils/runMetrics";
import { ComparisonSummary } from "./components/ComparisonSummary";

export interface RunComparisonViewProps {
	runs: RunRecord[];
	projectNames: ReadonlyMap<string, string>;
	now: number;
	isAskingAgent: boolean;
	onBack: () => void;
	onOpenRun: (runId: string) => void;
	onAskAgent: () => void;
}

const LABEL_CELL =
	"sticky left-0 w-44 bg-background px-4 py-2.5 text-left align-top font-normal text-muted-foreground text-xs";

function SectionRow({ span, children }: { span: number; children: ReactNode }) {
	return (
		<tr className="border-border/50 border-t bg-muted/40">
			<th
				colSpan={span}
				scope="colgroup"
				className="px-4 py-1.5 text-left font-semibold text-[10px] text-muted-foreground/80 uppercase tracking-wider"
			>
				{children}
			</th>
		</tr>
	);
}

function ValueRow({
	label,
	values,
	mono,
}: {
	label: ReactNode;
	values: { key: string; text: string }[];
	mono: boolean;
}) {
	return (
		<tr className="border-border/50 border-t">
			<th scope="row" className={LABEL_CELL}>
				<span className={cn("break-words", mono && "font-mono")}>{label}</span>
			</th>
			{values.map((value) => (
				<td
					key={value.key}
					className={cn(
						"break-words px-4 py-2.5 align-top",
						mono ? "font-mono text-xs" : "text-sm",
					)}
				>
					{value.text}
				</td>
			))}
		</tr>
	);
}

export function RunComparisonView({
	runs,
	projectNames,
	now,
	isAskingAgent,
	onBack,
	onOpenRun,
	onAskAgent,
}: RunComparisonViewProps) {
	const { t } = useLingui();
	const gpuLabel = useGpuLabel();
	const { formatNumber } = useFormat();
	const span = runs.length + 1;
	const metricKeys = [
		...new Set(runs.flatMap((run) => Object.keys(run.artifacts.metrics ?? {}))),
	].sort();
	const none = "—";
	const argumentsOf = new Map(
		runs.map((run) => [run.id, runArguments(run.spec.args)]),
	);
	const argumentKeys = [
		...new Set([...argumentsOf.values()].flatMap((entry) => [...entry.keys()])),
	];
	const settings: {
		key: string;
		label: ReactNode;
		value: (run: RunRecord) => string;
		mono?: boolean;
	}[] = [
		{
			key: "model",
			label: <Trans>Model</Trans>,
			value: (run) => run.configuration?.model ?? none,
		},
		{
			key: "dataset",
			label: <Trans>Dataset</Trans>,
			value: (run) => run.configuration?.dataset ?? none,
		},
		...argumentKeys.map((name) => ({
			key: `argument:${name}`,
			label: name ?? <Trans>Arguments</Trans>,
			value: (run: RunRecord) => {
				const value = argumentsOf.get(run.id)?.get(name);
				return value === undefined ? none : value || t`On`;
			},
			mono: name !== null,
		})),
		{
			key: "seed",
			label: <Trans>Seed</Trans>,
			value: ({ spec }) =>
				spec.seed === undefined ? none : formatNumber(spec.seed),
		},
		{
			key: "command",
			label: <Trans>Command</Trans>,
			value: (run) => run.spec.command,
			mono: true,
		},
		{
			key: "project",
			label: <Trans>Project</Trans>,
			value: (run) => projectNames.get(run.projectId) ?? none,
		},
		{
			key: "gpus",
			label: <Trans>Compute</Trans>,
			value: gpuLabel,
		},
	];
	const outcomes: typeof settings = [
		{
			key: "duration",
			label: <Trans>Duration</Trans>,
			value: (run) =>
				run.startedAt
					? formatElapsed(run.startedAt, run.finishedAt ?? now)
					: none,
		},
		{
			key: "checkpoints",
			label: <Trans>Checkpoints</Trans>,
			value: (run) => formatNumber(run.artifacts.checkpoints.length),
		},
	];
	const isChanged = (row: (typeof settings)[number]) =>
		new Set(runs.map(row.value)).size > 1;
	const changed = settings.filter(isChanged);
	const same = settings.filter(
		(row) => !isChanged(row) && runs[0] && row.value(runs[0]) !== none,
	);
	const row = ({ key, label, value, mono }: (typeof settings)[number]) => (
		<ValueRow
			key={key}
			label={label}
			mono={mono === true}
			values={runs.map((run) => ({ key: run.id, text: value(run) }))}
		/>
	);

	return (
		<div className="relative flex h-full w-full flex-1 flex-col overflow-hidden">
			<PageHeader
				start={
					<span className="flex min-w-0 items-center gap-2 text-[13px]">
						<button
							type="button"
							onClick={onBack}
							className="text-muted-foreground hover:text-foreground"
						>
							<Trans context="training section">Runs</Trans>
						</button>
						<LuChevronRight className="size-3 text-muted-foreground" />
						<span className="truncate">
							<Trans>Compare</Trans>
						</span>
					</span>
				}
			/>
			<div className="min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto w-full max-w-[1440px] px-4 pt-6 pb-10 md:px-8">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<h1 className="font-medium text-[1.875rem] leading-tight tracking-tight">
							<Trans>Compare runs</Trans>
						</h1>
						<Button
							size="sm"
							variant="outline"
							onClick={onAskAgent}
							disabled={isAskingAgent}
						>
							<LuBot className="size-3.5" />
							<Trans>Ask agent which is better</Trans>
						</Button>
					</div>

					<div className="mt-4 space-y-4">
						<ComparisonSummary runs={runs} />
						<RunProgressChart
							series={runs.flatMap((run) =>
								run.progress?.samples.length
									? [{ name: run.spec.name, samples: run.progress.samples }]
									: [],
							)}
						/>
					</div>

					<div className="mt-5 overflow-x-auto rounded-xl border border-border">
						<table className="w-full table-fixed border-collapse text-sm">
							<thead>
								<tr>
									<th className={LABEL_CELL}>
										<span className="sr-only">
											<Trans>Run</Trans>
										</span>
									</th>
									{runs.map((run) => (
										<th
											key={run.id}
											scope="col"
											className="px-4 py-3 text-left align-top font-normal"
										>
											<button
												type="button"
												onClick={() => onOpenRun(run.id)}
												className="block max-w-full truncate text-left font-medium text-sm hover:underline"
												title={run.spec.name}
											>
												{run.spec.name}
											</button>
											<AnvilRunStatusBadge
												status={run.status}
												className="mt-1.5"
											/>
										</th>
									))}
								</tr>
							</thead>
							<tbody>
								<SectionRow span={span}>
									<Trans>Results</Trans>
								</SectionRow>
								{metricKeys.length === 0 ? (
									<tr className="border-border/50 border-t">
										<td
											colSpan={span}
											className="px-4 py-3 text-muted-foreground text-sm"
										>
											<Trans>None of these runs wrote metrics.json yet.</Trans>
										</td>
									</tr>
								) : (
									metricKeys.map((key) => {
										const best = bestRunByMetric(
											key,
											runs.map((run) => ({
												runId: run.id,
												value: run.artifacts.metrics?.[key],
											})),
										);
										return (
											<tr key={key} className="border-border/50 border-t">
												<th scope="row" className={LABEL_CELL}>
													<span className="block truncate" title={key}>
														{metricLabel(key)}
													</span>
												</th>
												{runs.map((run) => {
													const value = run.artifacts.metrics?.[key];
													const isBest = best === run.id;
													return (
														<td
															key={run.id}
															className={cn(
																"px-4 py-2.5 align-top tabular-nums",
																isBest &&
																	"font-medium text-emerald-700 dark:text-emerald-400",
															)}
														>
															<span className="inline-flex items-center gap-1">
																{value === undefined
																	? none
																	: formatNumber(
																			value,
																			metricFormat(key, value),
																		)}
																{isBest && (
																	<LuCheck
																		role="img"
																		aria-label={t`Best`}
																		className="size-3.5"
																	/>
																)}
															</span>
														</td>
													);
												})}
											</tr>
										);
									})
								)}
								{outcomes.map(row)}
								<SectionRow span={span}>
									<Trans>What changed</Trans>
								</SectionRow>
								{changed.length > 0 ? (
									changed.map(row)
								) : (
									<tr className="border-border/50 border-t">
										<td
											colSpan={span}
											className="px-4 py-3 text-muted-foreground text-sm"
										>
											<Trans>
												The recorded settings are the same. The difference may
												be in the code.
											</Trans>
										</td>
									</tr>
								)}
							</tbody>
						</table>
					</div>
					{same.length > 0 && runs[0] && (
						<AnvilDisclosure
							label={<Trans>Settings that stayed the same</Trans>}
							className="mt-3 text-sm"
							triggerClassName="text-muted-foreground"
						>
							<dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 px-4">
								{same.map(({ key, label, value, mono }) => (
									<div key={key} className="contents">
										<dt
											className={cn(
												"text-muted-foreground text-xs leading-5",
												mono && "font-mono",
											)}
										>
											{label}
										</dt>
										<dd
											className={cn("break-words", mono && "font-mono text-xs")}
										>
											{runs[0] && value(runs[0])}
										</dd>
									</div>
								))}
							</dl>
						</AnvilDisclosure>
					)}
				</div>
			</div>
		</div>
	);
}
