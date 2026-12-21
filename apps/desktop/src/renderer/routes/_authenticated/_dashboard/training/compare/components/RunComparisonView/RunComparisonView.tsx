import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { LuBot, LuCheck, LuChevronRight } from "react-icons/lu";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { RunProgressChart } from "../../../components/RunProgressChart";
import type { RunRecord } from "../../../types";
import { bestRunByMetric } from "../../utils/bestRunByMetric";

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
	const differs = new Set(values.map((value) => value.text)).size > 1;
	return (
		<tr className="border-border/50 border-t">
			<th scope="row" className={LABEL_CELL}>
				<span className="flex items-center gap-1.5">
					{label}
					{differs && (
						<span
							aria-hidden
							className="size-1.5 shrink-0 rounded-full bg-warning"
						/>
					)}
				</span>
			</th>
			{values.map((value) => (
				<td
					key={value.key}
					className={cn(
						"break-words px-4 py-2.5 align-top",
						mono ? "font-mono text-xs" : "text-sm",
						differs ? "text-foreground" : "text-muted-foreground",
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
	const { formatNumber, formatList } = useFormat();
	const span = runs.length + 1;
	const metricKeys = [
		...new Set(runs.flatMap((run) => Object.keys(run.artifacts.metrics ?? {}))),
	].sort();
	const none = "—";
	const settings: {
		label: ReactNode;
		value: (run: RunRecord) => string;
		mono?: boolean;
	}[] = [
		{
			label: <Trans>Project</Trans>,
			value: (run) => projectNames.get(run.projectId) ?? none,
		},
		{
			label: <Trans>Command</Trans>,
			value: (run) => run.spec.command,
			mono: true,
		},
		{
			label: <Trans>Arguments</Trans>,
			value: (run) => run.spec.args.join(" ") || none,
			mono: true,
		},
		{
			label: <Trans>GPUs</Trans>,
			value: (run) =>
				run.spec.gpuIds.length > 0
					? formatList(run.spec.gpuIds.map(String))
					: none,
		},
		{
			label: <Trans>Duration</Trans>,
			value: (run) =>
				run.startedAt
					? formatElapsed(run.startedAt, run.finishedAt ?? now)
					: none,
		},
		{
			label: <Trans>Exit code</Trans>,
			value: (run) => (run.exitCode === null ? none : String(run.exitCode)),
		},
		{
			label: <Trans>Checkpoints</Trans>,
			value: (run) => formatNumber(run.artifacts.checkpoints.length),
		},
	];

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
							<Trans>Training runs</Trans>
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

					<div className="mt-4">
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
														{key}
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
																isBest && "font-medium text-success",
															)}
														>
															<span className="inline-flex items-center gap-1">
																{value === undefined
																	? none
																	: formatNumber(value, {
																			maximumSignificantDigits: 4,
																		})}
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
								<SectionRow span={span}>
									<Trans>Settings</Trans>
								</SectionRow>
								{settings.map((row, index) => (
									<ValueRow
										// biome-ignore lint/suspicious/noArrayIndexKey: the settings rows are a fixed list
										key={index}
										label={row.label}
										mono={row.mono === true}
										values={runs.map((run) => ({
											key: run.id,
											text: row.value(run),
										}))}
									/>
								))}
							</tbody>
						</table>
					</div>
					<p className="mt-3 flex items-center gap-1.5 text-muted-foreground text-xs">
						<span aria-hidden className="size-1.5 rounded-full bg-warning" />
						<Trans>Settings that differ between the runs</Trans>
					</p>
				</div>
			</div>
		</div>
	);
}
