import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { LuArrowUp, LuCheck, LuRotateCw } from "react-icons/lu";
import {
	formatUpdateVersion,
	UPDATE_EXIT_MS,
	type UpdatePhase,
} from "renderer/hooks/useUpdateControl";
import { DitherFill } from "./components/DitherFill";

const ICON_STROKE_WIDTH = 2;

interface UpdateButtonViewProps {
	phase: UpdatePhase;
	isLeaving?: boolean;
	version?: string;
	percent?: number | null;
	error?: string;
	iconOnly?: boolean;
	tooltipSide?: "top" | "right" | "bottom";
	onActivate: () => void;
}

/** One fixed width in every state, so its neighbours move only when it appears and leaves. */
export function UpdateButtonView({
	phase,
	isLeaving = false,
	version,
	percent = null,
	error,
	iconOnly = false,
	tooltipSide = "bottom",
	onActivate,
}: UpdateButtonViewProps) {
	const { t } = useLingui();
	const { formatPercent } = useFormat();
	const isOffer = phase === "ready" || phase === "available";
	const isBusy = phase === "downloading" || phase === "installing";
	const isActionable = isOffer || phase === "error";
	const versionLabel = version ? `v${formatUpdateVersion(version)}` : null;

	const label = {
		downloading:
			percent !== null
				? formatPercent(Math.floor(percent) / 100, { maximumFractionDigits: 0 })
				: t({ message: "Updating…" }),
		ready: t({ message: "Update" }),
		available: t({ message: "Update" }),
		installing: t({ message: "Updating…" }),
		error: t({ message: "Retry" }),
		updated: t({ message: "Updated" }),
	}[phase];

	const hint = {
		downloading: t({ message: "Downloading update" }),
		ready: t({ message: "Install the update. Sessions keep running" }),
		available: t({ message: "Open the download page" }),
		installing: t({ message: "Updating…" }),
		error: `${error ?? t({ message: "Update failed" })} · ${t({ message: "Retry" })}`,
		updated: t({ message: "Updated" }),
	}[phase];
	const tooltip =
		versionLabel && phase !== "error" ? `${hint} · ${versionLabel}` : hint;
	const accessibleName = tooltip.includes(label)
		? tooltip
		: `${label} · ${tooltip}`;

	return (
		<Tooltip delayDuration={300}>
			<TooltipTrigger asChild>
				<button
					type="button"
					onClick={onActivate}
					aria-disabled={!isActionable}
					aria-label={accessibleName}
					className={cn(
						"relative flex shrink-0 items-center justify-center gap-1 overflow-hidden rounded-md text-xs font-medium tabular-nums outline-none transition-[background-color,color,opacity] focus-visible:ring-1 focus-visible:ring-ring",
						iconOnly ? "size-7" : "h-6 w-[76px]",
						!isActionable && "cursor-default",
						isLeaving && "opacity-0",
						isOffer &&
							"bg-highlight text-highlight-foreground hover:bg-highlight/90",
						isBusy && "bg-fill-hover/60 text-foreground",
						phase === "updated" && "text-muted-foreground",
						phase === "error" &&
							"bg-destructive/10 text-destructive ring-1 ring-inset ring-destructive/25 hover:bg-destructive/15",
					)}
					style={{ transitionDuration: `${UPDATE_EXIT_MS}ms` }}
				>
					{isBusy && (
						<DitherFill
							percent={phase === "downloading" ? percent : null}
							className="opacity-40"
						/>
					)}
					{(isOffer || (iconOnly && isBusy)) && (
						<LuArrowUp
							className="relative size-3.5"
							strokeWidth={ICON_STROKE_WIDTH}
						/>
					)}
					{phase === "updated" && (
						<LuCheck
							className="relative size-3.5 text-highlight"
							strokeWidth={ICON_STROKE_WIDTH}
						/>
					)}
					{phase === "error" && (
						<LuRotateCw
							className="relative size-3.5"
							strokeWidth={ICON_STROKE_WIDTH}
						/>
					)}
					{!iconOnly && <span className="relative truncate">{label}</span>}
				</button>
			</TooltipTrigger>
			<TooltipContent side={tooltipSide}>{tooltip}</TooltipContent>
		</Tooltip>
	);
}
