import type { RunStatus } from "@anvil/core";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { cn } from "@superset/ui/utils";
import {
	LuCircleCheck,
	LuCircleDashed,
	LuCircleMinus,
	LuCircleX,
	LuLoaderCircle,
} from "react-icons/lu";
import { useRunStatusLabel } from "../../hooks/useRunStatusLabel";

const ICONS = {
	queued: LuCircleDashed,
	succeeded: LuCircleCheck,
	failed: LuCircleX,
	canceled: LuCircleMinus,
	interrupted: LuCircleMinus,
};

/** The state of a run as one small mark. Each state has its own shape, so color is not needed to tell them apart. */
export function RunStatusGlyph({
	status,
	className,
}: {
	status: RunStatus;
	className?: string;
}) {
	const label = useRunStatusLabel()(status);
	if (status === "running" || status === "canceling")
		return (
			<SpinningIcon
				icon={LuLoaderCircle}
				aria-label={label}
				className={cn(
					"size-3.5 animate-spin text-[var(--anvil-ink-blue)] motion-reduce:animate-none",
					className,
				)}
			/>
		);
	const Icon = ICONS[status];
	return (
		<Icon
			role="img"
			aria-label={label}
			className={cn(
				"size-3.5 shrink-0",
				status === "failed" ? "text-destructive" : "text-muted-foreground",
				className,
			)}
		/>
	);
}
