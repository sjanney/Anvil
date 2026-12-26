import { Trans, useLingui } from "@lingui/react/macro";
import { LuLock } from "react-icons/lu";
import { ModelIcon } from "../../../../../../components/ModelIcon";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { HubFilters } from "../../../../../components/HubFilters";
import { HubSortSelect } from "../../../../../components/HubSortSelect";
import type { HubSearch } from "../../../../../hooks/useHubSearch";
import type { useModelDownloads } from "../../../../../hooks/useModelDownloads";
import { shortName, weightBytes } from "../../../../../utils/hubModel";
import { DownloadMark } from "../../../DownloadMark";
import { ListSearch } from "../../../ListSearch";
import { ProviderFilter } from "../../../ProviderFilter";
import { FILTER_TRIGGER, ROW_ICON } from "../../constants";
import type { TabList } from "../../types";

/** Models on Hugging Face, with the memory that their weights need. */
export function useModelList(
	search: HubSearch,
	downloads: ReturnType<typeof useModelDownloads>["downloads"],
): TabList {
	const { t } = useLingui();
	const formatBytes = useFormatBytes();
	const { catalog, text, setText, provider, toggleProvider, filters } = search;
	const names = (catalog.data ?? []).map(({ id }) => shortName(id));
	const isRepeated = (name: string) =>
		names.indexOf(name) !== names.lastIndexOf(name);
	return {
		sections: [
			{
				key: "models",
				entries: (catalog.data ?? []).map((entry) => {
					const { id, gated } = entry;
					const bytes = weightBytes(entry);
					return {
						id,
						name: shortName(id),
						subtitle: isRepeated(shortName(id)) && id.split("/")[0],
						icon: <ModelIcon id={id} className={ROW_ICON} />,
						note: gated && (
							<LuLock
								role="img"
								aria-label={t`Needs approval`}
								className="size-3 self-center"
							/>
						),
						detail: bytes === null ? null : formatBytes(bytes),
						mark: (
							<DownloadMark
								status={downloads.find((saved) => saved.id === id)?.status}
							/>
						),
					};
				}),
			},
		],
		isLoading: catalog.isPending,
		isStale: catalog.isPlaceholderData,
		error: catalog.error,
		onRetry: () => void catalog.refetch(),
		controls: (
			<>
				<ListSearch value={text} onChange={setText} label={t`Search models`}>
					<HubSortSelect
						value={filters.sort}
						onChange={filters.setSort}
						triggerClassName={FILTER_TRIGGER}
					/>
				</ListSearch>
				<ProviderFilter
					selected={provider?.author ?? null}
					onToggle={toggleProvider}
				/>
				<div className="flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-border border-b px-2 hide-scrollbar">
					<HubFilters filters={filters} triggerClassName={FILTER_TRIGGER} />
				</div>
				<p className="px-3.5 pt-2 text-right text-muted-foreground text-xs">
					<Trans>Memory to load the weights</Trans>
				</p>
			</>
		),
		footer: null,
	};
}
