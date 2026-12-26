import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { cn } from "@superset/ui/utils";
import { LuCheck } from "react-icons/lu";
import { isContactLost } from "../../../utils/runPlace";
import { OPEN_ROW } from "../../constants";
import { useRunStatusLabel } from "../../hooks/useRunStatusLabel";
import type { TrainingRunRow } from "../../types";
import { headlineMetric, metricFormat } from "../../utils/runMetrics";
import { DismissButton } from "../DismissButton";
import { RunStatusGlyph } from "../RunStatusGlyph";
import { StatusTag } from "../StatusTag";

export function RunListRow({
	run,
	name,
	value,
	placeName,
	now,
	isOpen,
	compareColor,
	onOpen,
	onToggleCompare,
	onDismiss,
}: {
	run: TrainingRunRow;
	/** The part of the name that tells this run from the others of its group. */
	name: string;
	/** Shown in place of the main result. */
	value?: string;
	/** Set for a run that trains somewhere else. */
	placeName?: string | null;
	now: number;
	isOpen: boolean;
	/** Set while the run is part of a comparison. */
	compareColor?: string;
	onOpen: () => void;
	/** Absent where runs cannot be picked for a comparison. */
	onToggleCompare?: () => void;
	/** Set for a problem that the person can leave as it is. */
	onDismiss?: () => void;
}) {
	const { t } = useLingui();
	const { formatCompactRelativeTime, formatNumber } = useFormat();
	const statusLabel = useRunStatusLabel();
	const result = headlineMetric(run.metrics);
	const isCompared = compareColor !== undefined;
	const fullName = run.spec.name;
	const isLost = isContactLost(run);
	const showsStatus = !result && run.status !== "succeeded";
	return (
		<li
			className={cn(
				"group/row relative mx-1.5 grid h-[30px] grid-cols-[1rem_minmax(0,1fr)_auto_auto] items-center gap-2 rounded-md px-2 text-[13px] hover:bg-fill-hover",
				isCompared && "bg-fill-selected hover:bg-fill-selected",
				isOpen && OPEN_ROW,
			)}
		>
			<span className="relative grid size-4 place-items-center">
				<RunStatusGlyph
					status={run.status}
					isContactLost={isLost}
					className={cn(
						onToggleCompare &&
							"group-focus-within/row:opacity-0 group-hover/row:opacity-0",
						isCompared && "opacity-0",
					)}
				/>
				{onToggleCompare && (
					<button
						type="button"
						aria-pressed={isCompared}
						aria-label={t`Compare ${fullName}`}
						tabIndex={-1}
						onClick={onToggleCompare}
						style={isCompared ? { backgroundColor: compareColor } : undefined}
						className={cn(
							"absolute inset-px z-10 grid place-items-center rounded-[4px] border-[1.5px] border-muted-foreground text-white opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100",
							isCompared && "border-transparent opacity-100",
						)}
					>
						{isCompared && (
							<LuCheck aria-hidden strokeWidth={3} className="size-2.5" />
						)}
					</button>
				)}
			</span>
			<button
				type="button"
				data-run-id={run.id}
				aria-current={isOpen ? "page" : undefined}
				title={placeName ? `${fullName} · ${placeName}` : fullName}
				onClick={onOpen}
				className="flex min-w-0 items-baseline gap-1.5 text-left outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset"
			>
				<span className={cn("truncate", !isOpen && "text-foreground/85")}>
					{name}
				</span>
				{run.spec.seed !== undefined && (
					<span className="shrink-0 text-muted-foreground tabular-nums">
						{t`seed ${formatNumber(run.spec.seed)}`}
					</span>
				)}
				{placeName && !isLost && (
					<span className="min-w-0 max-w-[45%] shrink-[100] truncate text-muted-foreground text-xs">
						{placeName}
					</span>
				)}
			</button>
			<span
				className={cn(
					"tabular-nums",
					isOpen && result
						? "text-foreground"
						: result
							? "text-foreground/85"
							: "text-muted-foreground",
				)}
			>
				{isLost ? (
					<StatusTag tone="warning">{t`No answer`}</StatusTag>
				) : value !== undefined ? (
					value
				) : result ? (
					formatNumber(result.value, metricFormat(result.key, result.value))
				) : run.status === "failed" ? (
					<StatusTag tone="problem">{statusLabel(run.status)}</StatusTag>
				) : showsStatus && run.status !== "running" ? (
					statusLabel(run.status)
				) : null}
			</span>
			<span className="hidden min-w-12 whitespace-nowrap text-right text-muted-foreground text-xs tabular-nums @min-[270px]:inline">
				{formatCompactRelativeTime(
					run.finishedAt ?? run.startedAt ?? run.createdAt,
					now,
				)}
			</span>
			{onDismiss && <DismissButton name={fullName} onDismiss={onDismiss} />}
		</li>
	);
}
