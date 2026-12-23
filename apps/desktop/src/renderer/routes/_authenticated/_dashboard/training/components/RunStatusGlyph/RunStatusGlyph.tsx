import type { RunStatus } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { cn } from "@superset/ui/utils";
import {
	LuCircleAlert,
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
	isContactLost = false,
}: {
	status: RunStatus;
	/** The run does not answer. It may still train. */
	isContactLost?: boolean;
	className?: string;
}) {
	const { t } = useLingui();
	const label = useRunStatusLabel()(status);
	if (isContactLost)
		return (
			<LuCircleAlert
				role="img"
				aria-label={t`No answer`}
				className={cn(
					"size-3.5 shrink-0 text-amber-600 dark:text-amber-400",
					className,
				)}
			/>
		);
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
