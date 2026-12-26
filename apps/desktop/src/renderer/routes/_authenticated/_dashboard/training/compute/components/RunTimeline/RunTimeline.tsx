import { Trans, useLingui } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import { isContactLost } from "../../../../utils/runPlace";
import { PaneSection } from "../../../components/PaneSection";
import { StatusTag } from "../../../components/StatusTag";
import { useRunStatusLabel } from "../../../hooks/useRunStatusLabel";
import type { TrainingRunRow } from "../../../types";
import { useProcessorName } from "../../hooks/useProcessorName";
import {
	isBusy,
	type Processor,
	processorsOfRun,
} from "../../utils/processors";
import { runSpans } from "../../utils/runSpans";

const WINDOW_MS = 2 * 60 * 60_000;
const MIN_LABEL_SHARE = 0.1;

/** Which run had each processor, on one time line. */
export function RunTimeline({
	processors,
	runs,
	now,
	onOpen,
}: {
	processors: Processor[];
	runs: TrainingRunRow[];
	now: number;
	onOpen: (processorId: string) => void;
}) {
	const { t } = useLingui();
	const { formatCompactRelativeTime, formatNumber } = useFormat();
	const nameOf = useProcessorName();
	const statusLabel = useRunStatusLabel();
	const from = now - WINDOW_MS;
	return (
		<PaneSection framed title={<Trans>Who used what, last 2 hours</Trans>}>
			<div className="grid grid-cols-[minmax(3rem,auto)_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-[13px]">
				{processors.map((processor) => {
					const { spans, busy } = runSpans(
						runs.filter(
							(run) =>
								run.startedAt !== null &&
								processorsOfRun(run, processors).includes(processor.id),
						),
						from,
						now,
					);
					const isLost = spans.some(({ run }) => isContactLost(run));
					const share = formatNumber(busy, {
						style: "percent",
						maximumFractionDigits: 0,
					});
					return (
						<div key={processor.id} className="contents">
							<button
								type="button"
								onClick={() => onOpen(processor.id)}
								className="max-w-32 truncate text-left text-muted-foreground hover:text-foreground hover:underline"
							>
								{nameOf(processor)}
							</button>
							<div className="relative h-7 rounded-md bg-muted-foreground/10">
								{spans.map(({ run, start, width }) => {
									const state = isContactLost(run)
										? t`No answer`
										: statusLabel(run.status);
									const label = `${run.spec.name}, ${state}, ${formatElapsed(run.startedAt ?? now, run.finishedAt ?? now)}`;
									return (
										<Link
											key={run.id}
											to="/training/$runId"
											params={{ runId: run.id }}
											title={label}
											aria-label={label}
											style={{
												left: `${start * 100}%`,
												width: `${width * 100}%`,
											}}
											className={cn(
												"absolute inset-y-0.5 flex min-w-1 items-center overflow-hidden rounded-[4px] border border-background bg-muted-foreground/35 text-xs outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring/60",
												isBusy(run) && "bg-[var(--anvil-ink-blue)]/45",
												run.status === "failed" && "bg-destructive/45",
												isContactLost(run) &&
													"border-warning border-dashed bg-transparent",
											)}
										>
											{width >= MIN_LABEL_SHARE && (
												<span className="truncate px-1.5">{run.spec.name}</span>
											)}
										</Link>
									);
								})}
							</div>
							<span className="text-right text-muted-foreground tabular-nums">
								{isLost ? (
									<StatusTag tone="warning">{t`No answer`}</StatusTag>
								) : (
									t`${share} busy`
								)}
							</span>
						</div>
					);
				})}
				<div className="col-start-2 flex justify-between text-muted-foreground text-xs">
					{[from, (from + now) / 2, now].map((at) => (
						<span key={at}>{formatCompactRelativeTime(at, now)}</span>
					))}
				</div>
			</div>
		</PaneSection>
	);
}
