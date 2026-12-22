import { SpinningIcon } from "@superset/ui/atoms/SpinningIcon";
import { cn } from "@superset/ui/utils";
import {
	LuCircleAlert,
	LuCircleCheck,
	LuCircleDashed,
	LuCircleMinus,
	LuCirclePause,
	LuCircleX,
	LuLoaderCircle,
} from "react-icons/lu";
import type { TeamTask } from "../../types";

const ICONS = {
	waiting: LuCircleDashed,
	blocked: LuCircleAlert,
	done: LuCircleCheck,
	failed: LuCircleX,
	canceled: LuCircleMinus,
};

/** The state of a task as one small mark. The row beside it says it in words. */
export function TeamTaskGlyph({
	status,
	workerState,
}: Pick<TeamTask, "status" | "workerState">) {
	if (status === "starting" || status === "running") {
		if (workerState === "needs_input")
			return (
				<LuCircleAlert aria-hidden className="size-3.5 shrink-0 text-warning" />
			);
		if (workerState === "idle")
			return (
				<LuCirclePause
					aria-hidden
					className="size-3.5 shrink-0 text-muted-foreground"
				/>
			);
		return (
			<SpinningIcon
				icon={LuLoaderCircle}
				aria-hidden
				className="size-3.5 shrink-0 animate-spin text-[var(--anvil-ink-blue)] motion-reduce:animate-none"
			/>
		);
	}
	const Icon = ICONS[status];
	return (
		<Icon
			aria-hidden
			className={cn(
				"size-3.5 shrink-0 text-muted-foreground",
				status === "blocked" && "text-warning",
				status === "failed" && "text-destructive",
			)}
		/>
	);
}
