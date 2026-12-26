import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { LuFlaskConical } from "react-icons/lu";
import type { NeedsYouItem } from "../../../../../utils/needsYouItems";
import { OPEN_ROW } from "../../../../constants";
import { TeamTaskGlyph } from "../../../../teams/components/TeamTaskGlyph";
import { useTaskStatusLabel } from "../../../../teams/hooks/useTaskStatusLabel";
import { DismissButton } from "../../../DismissButton";
import { StatusTag } from "../../../StatusTag";

export function NeedsYouRow({
	item,
	isOpen,
	onOpen,
	onDismiss,
}: {
	item: NeedsYouItem;
	isOpen: boolean;
	onOpen: () => void;
	onDismiss?: () => void;
}) {
	const { t } = useLingui();
	const taskLabel = useTaskStatusLabel();
	const { title } = item;
	return (
		<li
			className={cn(
				"group/row relative mx-1.5 flex h-[30px] items-center gap-2 rounded-md px-2 text-[13px] hover:bg-fill-hover",
				isOpen && OPEN_ROW,
			)}
		>
			<span className="grid size-4 shrink-0 place-items-center">
				{item.kind === "proposal" ? (
					<span aria-hidden className="size-2 rounded-full bg-highlight" />
				) : item.kind === "experiment" ? (
					<LuFlaskConical aria-hidden className="size-3.5 text-warning" />
				) : (
					<TeamTaskGlyph
						status={item.task.status}
						workerState={item.task.workerState}
					/>
				)}
			</span>
			<button
				type="button"
				data-needs-you={item.key}
				aria-current={isOpen ? "page" : undefined}
				title={title}
				onClick={onOpen}
				className="min-w-0 flex-1 truncate text-left outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset"
			>
				{title}
			</button>
			<StatusTag
				tone={
					item.kind === "proposal"
						? "highlight"
						: item.kind === "task" && item.task.status === "failed"
							? "problem"
							: "warning"
				}
				className="max-w-[45%] shrink-0"
			>
				{item.kind === "proposal"
					? t({ message: "Approve?", context: "a run plan that waits" })
					: item.kind === "experiment"
						? t({ message: "Stalled", context: "experiment" })
						: taskLabel(item.task)}
			</StatusTag>
			{onDismiss && <DismissButton name={title} onDismiss={onDismiss} />}
		</li>
	);
}
