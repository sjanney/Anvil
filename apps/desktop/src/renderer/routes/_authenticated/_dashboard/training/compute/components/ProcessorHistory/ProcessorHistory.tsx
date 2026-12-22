import { errorMessage } from "@superset/i18n/errors";
import { Skeleton } from "@superset/ui/skeleton";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { useGpuHistory } from "../../hooks/useGpuHistory";
import { useProcessorName } from "../../hooks/useProcessorName";
import type { Processor } from "../../utils/processors";
import { UsageChart } from "../UsageChart";

/** The usage chart of one GPU, with the readings that the host kept. */
export function ProcessorHistory({
	processor,
	minutes,
	title,
	className,
}: {
	processor: Processor;
	minutes: number;
	title?: ReactNode;
	className?: string;
}) {
	const history = useGpuHistory(minutes);
	const nameOf = useProcessorName();
	if (history.error)
		return (
			<p role="alert" className="text-[13px] text-muted-foreground">
				{errorMessage(history.error)}
			</p>
		);
	if (!history.data)
		return <Skeleton className={cn("h-40 w-full", className)} />;
	return (
		<UsageChart
			name={nameOf(processor)}
			title={title}
			samples={
				history.data.devices.find(({ id }) => id === processor.historyId)
					?.samples ?? []
			}
			from={history.data.from}
			to={history.data.to}
			current={processor}
			className={className}
		/>
	);
}
