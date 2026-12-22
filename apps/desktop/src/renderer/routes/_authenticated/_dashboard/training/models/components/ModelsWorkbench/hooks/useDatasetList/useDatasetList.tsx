import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { LuFileText } from "react-icons/lu";
import { ModelIcon } from "../../../../../../components/ModelIcon";
import { CURATED_DATASETS } from "../../../../../components/HubBrowser";
import { HubSortSelect } from "../../../../../components/HubSortSelect";
import type { HubSearch } from "../../../../../hooks/useHubSearch";
import { useRunHistory } from "../../../../../hooks/useRunHistory";
import { shortName } from "../../../../../utils/hubModel";
import { isHubDataset, runDatasets } from "../../../../utils/runDatasets";
import { ListSearch } from "../../../ListSearch";
import { FILTER_TRIGGER, ROW_ICON } from "../../constants";
import type { TabList } from "../../types";

/** Datasets from your runs, then a few that work as they are, then Hugging Face. */
export function useDatasetList({
	catalog,
	text,
	setText,
	query,
	filters,
}: HubSearch): TabList {
	const { t, i18n } = useLingui();
	const { formatNumber } = useFormat();
	const wanted = text.trim().toLowerCase();
	const matches = (id: string) => id.toLowerCase().includes(wanted);
	const used = runDatasets(useRunHistory()).filter(matches);
	const curated = CURATED_DATASETS.filter(
		({ id }) => matches(id) && !used.includes(id),
	);
	const above = new Set([...used, ...curated.map(({ id }) => id)]);
	const row = (id: string) => ({
		id,
		name: isHubDataset(id) ? shortName(id) : id,
		icon: isHubDataset(id) ? (
			<ModelIcon id={id} className={ROW_ICON} />
		) : (
			<LuFileText
				aria-hidden
				className="mx-auto size-3.5 text-muted-foreground"
			/>
		),
	});
	return {
		sections: [
			{
				key: "used",
				title: <Trans>From your runs</Trans>,
				entries: used.map(row),
			},
			{
				key: "curated",
				title: <Trans>Good for a first fine-tune</Trans>,
				entries: curated.map(({ id, purpose }) => ({
					...row(id),
					subtitle: i18n._(purpose),
				})),
			},
			{
				key: "hub",
				title: query ? (
					<Trans>On Hugging Face</Trans>
				) : (
					<Trans>More on Hugging Face</Trans>
				),
				entries: (catalog.data ?? [])
					.filter(({ id }) => !above.has(id))
					.map(({ id, downloads }) => ({
						...row(id),
						detail: formatNumber(downloads, {
							notation: "compact",
							maximumFractionDigits: 1,
						}),
					})),
			},
		],
		isLoading: catalog.isPending,
		isStale: catalog.isPlaceholderData,
		error: catalog.error,
		onRetry: () => void catalog.refetch(),
		controls: (
			<ListSearch value={text} onChange={setText} label={t`Search datasets`}>
				<HubSortSelect
					value={filters.sort}
					onChange={filters.setSort}
					triggerClassName={FILTER_TRIGGER}
				/>
			</ListSearch>
		),
	};
}
