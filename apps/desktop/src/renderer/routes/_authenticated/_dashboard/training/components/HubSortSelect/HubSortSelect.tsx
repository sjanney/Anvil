import { Trans, useLingui } from "@lingui/react/macro";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import type { HubSort } from "../../hooks/useHubSearch";

export function HubSortSelect({
	value,
	onChange,
	triggerClassName,
}: {
	value: HubSort;
	onChange: (sort: HubSort) => void;
	triggerClassName?: string;
}) {
	const { t } = useLingui();
	return (
		<Select value={value} onValueChange={onChange}>
			<SelectTrigger aria-label={t`Sort by`} className={triggerClassName}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value="downloads">
					<Trans>Downloads</Trans>
				</SelectItem>
				<SelectItem value="trendingScore">
					<Trans>Trending</Trans>
				</SelectItem>
				<SelectItem value="likes">
					<Trans>Likes</Trans>
				</SelectItem>
			</SelectContent>
		</Select>
	);
}
