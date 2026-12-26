import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Kbd } from "@superset/ui/kbd";
import { Skeleton } from "@superset/ui/skeleton";
import { cn } from "@superset/ui/utils";
import type { KeyboardEvent } from "react";
import { LuFlaskConical } from "react-icons/lu";
import { useFormatBytes } from "../../../hooks/useFormatBytes";
import type { NeedsYouItem } from "../../../utils/needsYouItems";
import { OPEN_ROW, RUN_COLORS } from "../../constants";
import { useSortLabel } from "../../hooks/useSortLabel";
import type { TrainingRunRow } from "../../types";
import { distinctNames } from "../../utils/distinctNames";
import type { RunListGroup } from "../../utils/groupRuns";
import { metricFormat } from "../../utils/runMetrics";
import type { RunSort } from "../../utils/sortRuns";
import { RunListRow } from "../RunListRow";
import { NeedsYouRow } from "./components/NeedsYouRow";

const STEP: Record<string, number> = {
	ArrowDown: 1,
	j: 1,
	ArrowUp: -1,
	k: -1,
};

export interface RunListProps {
	/** What waits for a person, apart from runs. It comes first. */
	items?: NeedsYouItem[];
	openProposalId?: string | null;
	onOpenItem?: (item: NeedsYouItem) => void;
	/** Hides an item or a failed run that the person does not want to act on. */
	onDismiss?: (key: string) => void;
	groups: RunListGroup<TrainingRunRow>[];
	sort?: RunSort;
	placeNameOf?: (run: TrainingRunRow) => string | null;
	isLoading: boolean;
	now: number;
	openRunId: string | null;
	openExperimentId: string | null;
	/** Runs of the comparison, in the order of the selection. */
	comparedIds: readonly string[];
	onOpenRun: (runId: string) => void;
	onOpenExperiment: (experimentId: string) => void;
	onToggleCompare: (runId: string) => void;
	onClearCompare: () => void;
	/** Set when this machine has older runs than the ones shown. */
	onLoadMore?: () => void;
}

const ENTRIES = "[data-run-id], [data-experiment-id], [data-needs-you]";

const isNeedsYou = ({ kind }: { kind: string }) => kind === "needs-you";

export function RunList({
	items = [],
	openProposalId,
	onOpenItem,
	onDismiss,
	groups,
	sort = { by: "date" },
	placeNameOf,
	isLoading,
	now,
	openRunId,
	openExperimentId,
	comparedIds,
	onOpenRun,
	onOpenExperiment,
	onToggleCompare,
	onClearCompare,
	onLoadMore,
}: RunListProps) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();

	const formatBytes = useFormatBytes();
	const sortLabel = useSortLabel()(sort);
	/** What the list is sorted by, so that the order explains itself. */
	const sortedValue = (run: TrainingRunRow) => {
		if (sort.by === "date") return undefined;
		if (sort.by === "duration")
			return run.startedAt === null
				? "—"
				: formatElapsed(run.startedAt, run.finishedAt ?? now);
		if (sort.by === "size")
			return run.bytes === undefined ? "—" : formatBytes(run.bytes);
		const value = run.metrics?.[sort.key];
		return value === undefined
			? "—"
			: formatNumber(value, metricFormat(sort.key, value));
	};

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		const current = (event.target as HTMLElement).closest<HTMLElement>(ENTRIES);
		if (!current) return;
		const step = STEP[event.key];
		if (step !== undefined) {
			const entries = [
				...event.currentTarget.querySelectorAll<HTMLElement>(ENTRIES),
			];
			const next = entries[entries.indexOf(current) + step];
			if (!next) return;
			event.preventDefault();
			next.focus();
			next.click();
		} else if (event.key === "x" && current.dataset.runId) {
			event.preventDefault();
			onToggleCompare(current.dataset.runId);
		} else if (event.key === "Escape" && comparedIds.length > 0) {
			event.preventDefault();
			onClearCompare();
		}
	};

	const itemRows = items.map((item) => (
		<NeedsYouRow
			key={item.key}
			item={item}
			isOpen={
				(item.kind === "proposal" && item.proposalId === openProposalId) ||
				(item.kind === "experiment" && item.experimentId === openExperimentId)
			}
			onOpen={() => onOpenItem?.(item)}
			onDismiss={
				item.canDismiss && onDismiss ? () => onDismiss(item.key) : undefined
			}
		/>
	));

	return (
		<>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: the arrow keys move between the buttons inside */}
			<div
				onKeyDown={handleKeyDown}
				className="@container min-h-0 flex-1 space-y-2 overflow-y-auto py-2"
			>
				{isLoading && (
					<div className="space-y-1.5 px-3.5 py-1">
						{["a", "b", "c", "d"].map((key) => (
							<Skeleton key={key} className="h-6 w-full" />
						))}
					</div>
				)}
				{!isLoading && groups.length === 0 && items.length === 0 && (
					<p className="px-3.5 py-6 text-center text-[13px] text-muted-foreground">
						<Trans>No matching runs</Trans>
					</p>
				)}
				{items.length > 0 && !groups.some(isNeedsYou) && (
					<section aria-label={t`Needs you`}>
						<h3 className="flex h-7 items-center px-3.5 text-muted-foreground text-xs">
							<Trans>Needs you</Trans>
						</h3>
						<ul>{itemRows}</ul>
					</section>
				)}
				{groups.map((group) => {
					const isExperiment = group.kind === "experiment";
					const names = distinctNames(group.runs.map(({ spec }) => spec.name));
					return (
						<section
							key={isExperiment ? group.experiment.id : group.kind}
							aria-label={
								isExperiment
									? group.experiment.goal
									: {
											sorted: sortLabel,
											"needs-you": t`Needs you`,
											pinned: t({
												message: "Pinned",
												context: "training runs",
											}),
											now: t({ message: "Now", context: "training runs" }),
											earlier: t({
												message: "Earlier",
												context: "training runs",
											}),
										}[group.kind]
							}
						>
							{isExperiment ? (
								<button
									type="button"
									data-experiment-id={group.experiment.id}
									aria-current={
										openExperimentId === group.experiment.id
											? "page"
											: undefined
									}
									title={group.experiment.goal}
									onClick={() => onOpenExperiment(group.experiment.id)}
									className={cn(
										"relative mx-1.5 flex h-7 w-[calc(100%-0.75rem)] items-center gap-2 rounded-md px-2 text-left text-muted-foreground text-xs outline-none hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset",
										openExperimentId === group.experiment.id &&
											cn(OPEN_ROW, "text-foreground"),
									)}
								>
									<span className="grid size-4 shrink-0 place-items-center">
										<LuFlaskConical aria-hidden className="size-3.5" />
									</span>
									<span className="min-w-0 flex-1 truncate">
										{group.experiment.goal}
									</span>
									<span className="shrink-0 tabular-nums">
										<Trans>
											{formatNumber(group.runs.length)} of{" "}
											{formatNumber(group.experiment.maxRuns)}
										</Trans>
									</span>
								</button>
							) : (
								<h3 className="flex h-7 items-center px-3.5 text-muted-foreground text-xs">
									{group.kind === "sorted" ? (
										sortLabel
									) : group.kind === "needs-you" ? (
										<Trans>Needs you</Trans>
									) : group.kind === "pinned" ? (
										<Trans context="training runs">Pinned</Trans>
									) : group.kind === "now" ? (
										<Trans context="training runs">Now</Trans>
									) : (
										<Trans context="training runs">Earlier</Trans>
									)}
									<span aria-hidden className="ml-auto tabular-nums">
										{formatNumber(
											group.runs.length +
												(isNeedsYou(group) ? items.length : 0),
										)}
									</span>
								</h3>
							)}
							<ul>
								{isNeedsYou(group) && itemRows}
								{group.runs.map((run, index) => {
									const slot = comparedIds.indexOf(run.id);
									return (
										<RunListRow
											key={run.id}
											run={run}
											placeName={placeNameOf?.(run)}
											name={names[index] ?? run.spec.name}
											value={sortedValue(run)}
											now={now}
											isOpen={openRunId === run.id}
											compareColor={
												slot < 0
													? undefined
													: RUN_COLORS[slot % RUN_COLORS.length]
											}
											onOpen={() => onOpenRun(run.id)}
											onToggleCompare={() => onToggleCompare(run.id)}
											onDismiss={
												isNeedsYou(group) &&
												run.status === "failed" &&
												onDismiss
													? () => onDismiss(run.id)
													: undefined
											}
										/>
									);
								})}
							</ul>
						</section>
					);
				})}
				{onLoadMore && (
					<div className="px-3.5 pt-1">
						<Button variant="ghost" size="xs" onClick={onLoadMore}>
							<Trans>Load older runs</Trans>
						</Button>
					</div>
				)}
			</div>
			<div className="flex h-9 shrink-0 items-center gap-3 border-border border-t px-3.5 text-muted-foreground text-xs">
				{comparedIds.length === 1 ? (
					<span className="flex-1">
						<Trans>Select another run to compare</Trans>
					</span>
				) : comparedIds.length > 1 ? (
					<span className="flex-1">
						<Trans>{comparedIds.length} runs selected</Trans>
					</span>
				) : (
					<>
						<span className="flex items-center gap-1">
							<Kbd>↑</Kbd>
							<Kbd>↓</Kbd>
							<Trans context="keyboard hint">move</Trans>
						</span>
						<span className="flex items-center gap-1">
							<Kbd>X</Kbd>
							<Trans context="keyboard hint">compare</Trans>
						</span>
					</>
				)}
				{comparedIds.length > 0 && (
					<button
						type="button"
						onClick={onClearCompare}
						className="hover:text-foreground"
					>
						<Trans>Clear</Trans>
					</button>
				)}
			</div>
		</>
	);
}
