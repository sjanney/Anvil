import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@superset/ui/tabs";
import { useNavigate } from "@tanstack/react-router";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { BackButton } from "../../../components/BackButton";
import {
	type CatalogEntry,
	CatalogList,
} from "../../../components/CatalogList";
import { WorkbenchList } from "../../../components/WorkbenchList";
import { WorkbenchPage } from "../../../components/WorkbenchPage";
import { PANE_TAB } from "../../../constants";
import { useHubSearch } from "../../../hooks/useHubSearch";
import { useListPane } from "../../../hooks/useListPane";
import { useModelDownloads } from "../../../hooks/useModelDownloads";
import { shortName } from "../../../utils/hubModel";
import { DatasetPane } from "../DatasetPane";
import { ModelPane } from "../ModelPane";
import { useDatasetList } from "./hooks/useDatasetList";
import { useMachineList } from "./hooks/useMachineList";
import { useModelList } from "./hooks/useModelList";
import { MODEL_TABS, type ModelTab } from "./types";

/** Models, datasets and what is on this machine, with the page of the open one beside the list. */
export function ModelsWorkbench({
	tab,
	id,
	query,
	provider,
}: {
	tab: ModelTab;
	id: string | undefined;
	query: string | undefined;
	provider: string | undefined;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const models = useModelDownloads();
	const modelSearch = useHubSearch({
		kind: "models",
		initialQuery: query,
		initialProvider: provider,
		enabled: tab === "models",
	});
	const datasetSearch = useHubSearch({
		kind: "datasets",
		enabled: tab === "datasets",
	});
	const lists = {
		models: useModelList(modelSearch, models.downloads),
		datasets: useDatasetList(datasetSearch),
		downloaded: useMachineList(models),
	};
	const list = lists[tab];

	const { ref, listWidth, isNarrow } = useListPane();
	const first = list.sections
		.flatMap(({ entries }) => entries)
		.find(({ runId }) => !runId);
	const openId = id ?? (isNarrow ? null : (first?.id ?? null));
	const showsList = !isNarrow || openId === null;

	const show = (next: { tab: ModelTab; id?: string }, replace: boolean) =>
		void navigate({
			to: "/training/models",
			search: { q: query, provider, ...next },
			replace,
		});
	const open = ({ id: entryId, runId }: CatalogEntry) =>
		runId
			? void navigate({ to: "/training/$runId", params: { runId } })
			: show({ tab, id: entryId }, !isNarrow);
	const labels = {
		models: t`Models`,
		datasets: t`Datasets`,
		downloaded: t`On this machine`,
	};
	const back = showsList ? undefined : (
		<BackButton onClick={() => show({ tab }, true)}>{labels[tab]}</BackButton>
	);

	return (
		<div ref={ref} className="flex h-full min-h-0 w-full min-w-0 flex-1">
			{showsList && (
				<WorkbenchList width={listWidth} isNarrow={isNarrow}>
					<Tabs
						value={tab}
						onValueChange={(value) =>
							show(
								{
									tab: MODEL_TABS.find((entry) => entry === value) ?? "models",
								},
								true,
							)
						}
						className="min-h-0 flex-1 gap-0"
					>
						<PageHeader
							reservesWindowControls={isNarrow}
							className="border-border border-b"
							contentClassName="gap-0 px-2"
							start={
								<TabsList className="h-auto min-w-0 shrink justify-start gap-0.5 overflow-x-auto bg-transparent p-0 hide-scrollbar">
									{MODEL_TABS.map((value) => (
										<TabsTrigger key={value} value={value} className={PANE_TAB}>
											{labels[value]}
										</TabsTrigger>
									))}
								</TabsList>
							}
						/>
						<TabsContent
							key={tab}
							value={tab}
							tabIndex={-1}
							className="flex min-h-0 flex-1 flex-col outline-none"
						>
							{list.controls}
							<CatalogList
								sections={list.sections}
								openId={openId}
								isLoading={list.isLoading}
								isStale={list.isStale}
								error={list.error}
								empty={
									tab === "downloaded" ? (
										<Trans>No models on this machine yet.</Trans>
									) : (
										<Trans>No results</Trans>
									)
								}
								onOpen={open}
								onRetry={list.onRetry}
							/>
							{models.active && (
								<div className="flex h-9 shrink-0 items-center gap-2 border-border border-t pr-1.5 pl-3.5 text-xs">
									<output className="min-w-0 flex-1 truncate">
										<Trans>Downloading {shortName(models.active.id)}</Trans>
									</output>
									<Button
										variant="ghost"
										size="xs"
										disabled={models.cancel.isPending}
										onClick={() =>
											models.active && models.cancel.mutate(models.active.id)
										}
									>
										<Trans>Cancel</Trans>
									</Button>
								</div>
							)}
							{list.footer && (
								<div className="shrink-0 border-border border-t px-3.5 py-2 text-muted-foreground text-xs">
									{list.footer}
								</div>
							)}
						</TabsContent>
					</Tabs>
				</WorkbenchList>
			)}
			{(!isNarrow || openId !== null) && (
				<WorkbenchPage isAlone={!showsList}>
					{openId === null ? (
						<PageHeader
							reservesWindowControls
							className="border-border border-b"
						/>
					) : tab === "datasets" ? (
						<DatasetPane key={openId} id={openId} back={back} />
					) : (
						<ModelPane
							key={openId}
							id={openId}
							listed={modelSearch.catalog.data?.find(
								(entry) => entry.id === openId,
							)}
							models={models}
							back={back}
							onDeleted={() => {
								if (tab === "downloaded") show({ tab }, true);
							}}
						/>
					)}
				</WorkbenchPage>
			)}
		</div>
	);
}
