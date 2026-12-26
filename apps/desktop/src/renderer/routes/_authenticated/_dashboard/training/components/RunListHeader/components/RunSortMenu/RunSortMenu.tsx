import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { cn } from "@superset/ui/utils";
import { LuArrowDownWideNarrow } from "react-icons/lu";
import { metricLabel } from "../../../../utils/runMetrics";
import type { RunSort } from "../../../../utils/sortRuns";

const METRIC = "metric:";

export function RunSortMenu({
	sort,
	metrics,
	onSort,
}: {
	sort: RunSort;
	metrics: readonly string[];
	onSort: (sort: RunSort) => void;
}) {
	const { t } = useLingui();
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t`Sort runs`}
					className={cn(
						"text-muted-foreground",
						sort.by !== "date" && "bg-fill-selected text-foreground",
					)}
				>
					<LuArrowDownWideNarrow aria-hidden className="size-3.5" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52">
				<DropdownMenuLabel className="font-normal text-muted-foreground text-xs">
					<Trans>Sort by</Trans>
				</DropdownMenuLabel>
				<DropdownMenuRadioGroup
					value={sort.by === "metric" ? METRIC + sort.key : sort.by}
					onValueChange={(value) =>
						onSort(
							value.startsWith(METRIC)
								? { by: "metric", key: value.slice(METRIC.length) }
								: { by: value as "date" | "duration" | "size" },
						)
					}
				>
					<DropdownMenuRadioItem value="date">
						<Trans>Date</Trans>
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="duration">
						<Trans>Duration</Trans>
					</DropdownMenuRadioItem>
					<DropdownMenuRadioItem value="size">
						<Trans>Size</Trans>
					</DropdownMenuRadioItem>
					{metrics.map((key) => (
						<DropdownMenuRadioItem key={key} value={METRIC + key}>
							<span className="truncate">{metricLabel(key)}</span>
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
