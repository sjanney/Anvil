import { Trans, useLingui } from "@lingui/react/macro";
import {
	DropdownMenuCheckboxItem,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
} from "@superset/ui/dropdown-menu";
import { useSortLabel } from "../../../../hooks/useSortLabel";
import { useWorkbenchStore } from "../../../../stores/workbenchStore";
import { isSameFilter, type SavedFilter } from "../../../../utils/savedFilter";

const NO_FILTER: SavedFilter = {
	filter: { text: "", status: "all", projectId: null },
	sort: { by: "date" },
};

/** The part of the filter menu that keeps a filter for later. */
export function SavedFilters({
	current,
	projects,
	onApply,
}: {
	current: SavedFilter;
	projects: readonly { id: string; name: string }[];
	onApply: (filter: SavedFilter) => void;
}) {
	const { t } = useLingui();
	const sortLabel = useSortLabel();
	const { savedFilters, saveFilter, removeFilter } = useWorkbenchStore();
	const isSaved = savedFilters.some((saved) => isSameFilter(saved, current));
	const canSave = !isSaved && !isSameFilter(current, NO_FILTER);
	if (savedFilters.length === 0 && !canSave) return null;

	const nameOf = ({ filter, sort }: SavedFilter) => {
		const status = {
			all: null,
			active: t({ message: "Active", context: "training runs" }),
			finished: t({ message: "Completed", context: "training runs" }),
			failed: t({ message: "Failed or stopped", context: "training runs" }),
			archived: t({ message: "Archived", context: "training runs" }),
		}[filter.status];
		return [
			filter.text.trim(),
			status,
			filter.projectId &&
				(projects.find(({ id }) => id === filter.projectId)?.name ??
					filter.projectId),
			filter.tag && `#${filter.tag}`,
			sort.by !== "date" && sortLabel(sort),
		]
			.filter(Boolean)
			.join(" · ");
	};

	return (
		<>
			<DropdownMenuSeparator />
			{savedFilters.length > 0 && (
				<DropdownMenuLabel className="font-normal text-muted-foreground text-xs">
					<Trans>Saved filters</Trans>
				</DropdownMenuLabel>
			)}
			{savedFilters.map((saved) => {
				const name = nameOf(saved);
				return (
					<DropdownMenuCheckboxItem
						key={name}
						checked={isSameFilter(saved, current)}
						onCheckedChange={(isOn) => onApply(isOn ? saved : NO_FILTER)}
					>
						<span className="truncate" title={name}>
							{name}
						</span>
					</DropdownMenuCheckboxItem>
				);
			})}
			{canSave && (
				<DropdownMenuItem inset onSelect={() => saveFilter(current)}>
					<Trans>Save this filter</Trans>
				</DropdownMenuItem>
			)}
			{isSaved && (
				<DropdownMenuItem inset onSelect={() => removeFilter(current)}>
					<Trans>Remove this filter</Trans>
				</DropdownMenuItem>
			)}
		</>
	);
}
