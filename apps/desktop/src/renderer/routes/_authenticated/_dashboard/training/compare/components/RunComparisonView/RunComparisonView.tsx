import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { LuBot, LuCheck } from "react-icons/lu";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { useWindowChromeEnabled } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";
import { useGpuLabel } from "renderer/routes/_authenticated/_dashboard/hooks/useGpuLabel";
import { PaneBody } from "../../../components/PaneBody";
import { RunProgressChart } from "../../../components/RunProgressChart";
import { RunStatusGlyph } from "../../../components/RunStatusGlyph";
import { TrainingPaneHeader } from "../../../components/TrainingPaneHeader";
import { PANE_SURFACE, RUN_COLORS } from "../../../constants";
import { useRunStatusLabel } from "../../../hooks/useRunStatusLabel";
import type { RunRecord } from "../../../types";
import { bestRunByMetric } from "../../../utils/bestRunByMetric";
import { describeMachine } from "../../../utils/describeMachine";
import { distinctNames } from "../../../utils/distinctNames";
import { metricChange } from "../../../utils/metricChange";
import { runArguments } from "../../../utils/runArguments";
import { metricFormat, metricLabel } from "../../../utils/runMetrics";
import { ComparisonSummary } from "./components/ComparisonSummary";
import { CopyTableMenu } from "./components/CopyTableMenu";
import { comparisonTable } from "./utils/comparisonTable";

export interface RunComparisonViewProps {
	placeNameOf?: (run: RunRecord) => string | null;
	runs: RunRecord[];
	projectNames: ReadonlyMap<string, string>;
	now: number;
	isAskingAgent: boolean;
	onBack: () => void;
	onOpenRun: (runId: string) => void;
	onAskAgent: () => void;
	/** Opens the agent pane. */
	agentToggle?: ReactNode;
	/** Follows the table. */
	children?: ReactNode;
}

const NONE = "—";
const LABEL_CELL =
	"sticky left-0 w-40 bg-[var(--anvil-surface)] py-2 pr-4 text-left align-baseline font-normal text-muted-foreground";

function SectionRow({ span, children }: { span: number; children: ReactNode }) {
	return (
		<tr>
			<th
				colSpan={span}
				scope="colgroup"
				className="pt-5 pb-1.5 text-left font-medium text-[13px]"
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
		<tr className="border-border border-t">
			<th scope="row" className={LABEL_CELL}>
				<span className={cn("break-words", mono && "font-mono text-xs")}>
					{label}
				</span>
			</th>
			{values.map((value) => (
				<td
					key={value.key}
					className={cn(
						"break-words px-3 py-2 align-baseline",
						mono && value.text !== NONE && "font-mono text-xs leading-5",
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
	agentToggle,
	placeNameOf,
	children,
}: RunComparisonViewProps) {
	const { t } = useLingui();
	const gpuLabel = useGpuLabel();
	const { formatNumber } = useFormat();
	const statusLabel = useRunStatusLabel();
	const isAlone = useWindowChromeEnabled();
	const names = distinctNames(runs.map(({ spec }) => spec.name));
	const span = runs.length + 1;
	const metricKeys = [
		...new Set(runs.flatMap((run) => Object.keys(run.artifacts.metrics ?? {}))),
	].sort();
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
			value: (run) => run.configuration?.model ?? NONE,
		},
		{
			key: "dataset",
			label: <Trans>Dataset</Trans>,
			value: (run) => run.configuration?.dataset ?? NONE,
		},
		{
			key: "testSet",
			label: <Trans>Test set</Trans>,
			value: (run) => run.configuration?.testSet ?? NONE,
		},
		...argumentKeys.map((name) => ({
			key: `argument:${name}`,
			label: name ?? <Trans>Arguments</Trans>,
			value: (run: RunRecord) => {
				const value = argumentsOf.get(run.id)?.get(name);
				return value === undefined ? NONE : value || t`On`;
			},
			mono: name !== null,
		})),
		{
			key: "seed",
			label: <Trans>Seed</Trans>,
			value: ({ spec }) =>
				spec.seed === undefined ? NONE : formatNumber(spec.seed),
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
			value: (run) => projectNames.get(run.projectId) ?? NONE,
		},
		{
			key: "gpus",
			label: <Trans>Compute</Trans>,
			value: (run) => placeNameOf?.(run) ?? gpuLabel(run),
		},
		{
			key: "machine",
			label: <Trans>Computer</Trans>,
			value: (run) => describeMachine(run.provenance?.machine) ?? NONE,
		},
	];
	const outcomes: typeof settings = [
		{
			key: "duration",
			label: <Trans>Duration</Trans>,
			value: (run) =>
				run.startedAt
					? formatElapsed(run.startedAt, run.finishedAt ?? now)
					: NONE,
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
		(row) => !isChanged(row) && runs[0] && row.value(runs[0]) !== NONE,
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
			<TrainingPaneHeader
				parent={
					isAlone && (
						<button
							type="button"
							onClick={onBack}
							className="hover:text-foreground"
						>
							<Trans context="training section">Runs</Trans>
						</button>
					)
				}
				title={
					<Plural
						value={runs.length}
						one="Compare # run"
						other="Compare # runs"
					/>
				}
				actions={
					<>
						<CopyTableMenu rows={comparisonTable(runs, names)} />
						<Button
							size="xs"
							variant="outline"
							onClick={onAskAgent}
							disabled={isAskingAgent}
						>
							<LuBot aria-hidden />
							<Trans>Ask agent which is better</Trans>
						</Button>
						{agentToggle}
					</>
				}
			/>
			<PaneBody summary={<ComparisonSummary runs={runs} />}>
				<RunProgressChart
					series={runs.map((run, index) => ({
						name: names[index] ?? run.spec.name,
						samples: run.progress?.samples ?? [],
					}))}
				/>

				<div className={cn(PANE_SURFACE, "w-fit min-w-full px-3 pb-2")}>
					<table className="w-full table-fixed border-collapse text-[13px]">
						<thead>
							<tr>
								<th className={cn(LABEL_CELL, "top-0 z-20")}>
									<span className="sr-only">
										<Trans>Run</Trans>
									</span>
								</th>
								{runs.map((run, index) => (
									<th
										key={run.id}
										scope="col"
										className="sticky top-0 z-10 bg-[var(--anvil-surface)] px-3 pt-2.5 pb-2 text-left align-top font-normal"
									>
										<button
											type="button"
											onClick={() => onOpenRun(run.id)}
											className="flex max-w-full items-center gap-2 text-left font-medium hover:underline"
											title={run.spec.name}
										>
											<span
												aria-hidden
												className="size-2 shrink-0 rounded-[2px]"
												style={{
													backgroundColor:
														RUN_COLORS[index % RUN_COLORS.length],
												}}
											/>
											<span className="truncate">{names[index]}</span>
										</button>
										<span className="mt-1 flex items-center gap-1.5 text-muted-foreground text-xs">
											<RunStatusGlyph status={run.status} />
											{statusLabel(run.status)}
											{index === 0 && (
												<>
													{" · "}
													<Trans context="starting point of an experiment">
														baseline
													</Trans>
												</>
											)}
										</span>
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							<SectionRow span={span}>
								<Trans>Results</Trans>
							</SectionRow>
							{metricKeys.length === 0 ? (
								<tr className="border-border border-t">
									<td colSpan={span} className="py-2 text-muted-foreground">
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
										<tr key={key} className="border-border border-t">
											<th scope="row" className={LABEL_CELL}>
												<span className="block truncate" title={key}>
													{metricLabel(key)}
												</span>
											</th>
											{runs.map((run, index) => {
												const value = run.artifacts.metrics?.[key];
												const isBest = best === run.id;
												const first = runs[0]?.artifacts.metrics?.[key];
												const change =
													index === 0 ||
													value === undefined ||
													first === undefined
														? null
														: metricChange(key, value, first);
												return (
													<td
														key={run.id}
														className={cn(
															"px-3 py-2 align-baseline tabular-nums",
															isBest && "font-medium text-[var(--anvil-good)]",
														)}
													>
														<span className="inline-flex items-center gap-1">
															{value === undefined
																? NONE
																: formatNumber(value, metricFormat(key, value))}
															{isBest && (
																<LuCheck
																	role="img"
																	aria-label={t`Best`}
																	className="size-3.5"
																/>
															)}
														</span>
														{change && change.change !== 0 && (
															<span
																className={cn(
																	"ml-2 font-normal text-xs",
																	change.isBetter
																		? "text-[var(--anvil-good)]"
																		: "text-muted-foreground",
																)}
															>
																{formatNumber(change.change, change.format)}
															</span>
														)}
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
								<tr className="border-border border-t">
									<td colSpan={span} className="py-2 text-muted-foreground">
										<Trans>
											The recorded settings are the same. The difference may be
											in the code.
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
						className="text-[13px]"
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
				{children}
			</PaneBody>
		</div>
	);
}
