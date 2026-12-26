import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Skeleton } from "@superset/ui/skeleton";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useState } from "react";
import { LuSearch } from "react-icons/lu";
import { useHubSearch } from "../../hooks/useHubSearch";
import { useModelDownloads } from "../../hooks/useModelDownloads";
import { HubFilters } from "../HubFilters";
import { HubSortSelect } from "../HubSortSelect";
import { ModelProviders } from "../ModelProviders";
import { CuratedDatasets } from "./components/CuratedDatasets";
import { DatasetPreview } from "./components/DatasetPreview";
import { HubRow } from "./components/HubRow";

interface HubBrowserProps {
	kind: "models" | "datasets";
	onSelect?: (id: string) => void;
	selectLabel?: ReactNode;
}

export function HubBrowser({ kind, onSelect, selectLabel }: HubBrowserProps) {
	const { t } = useLingui();
	const [previewed, setPreviewed] = useState<string | null>(null);
	const { catalog, text, setText, query, provider, toggleProvider, filters } =
		useHubSearch({ kind });
	const { sort } = filters;
	const searchLabel = kind === "models" ? t`Search models` : t`Search`;
	const { downloads, active, problem, download, cancel } = useModelDownloads({
		enabled: kind === "models",
	});

	return (
		<div className="@container min-w-0 space-y-4">
			{kind === "models" && (
				<ModelProviders
					selected={provider?.author ?? null}
					onSelect={toggleProvider}
				/>
			)}
			<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-[var(--anvil-surface)] p-2">
				<div className="relative min-w-40 flex-1">
					<LuSearch
						aria-hidden
						className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
					/>
					<Input
						type="search"
						value={text}
						onChange={(event) => setText(event.target.value)}
						maxLength={120}
						aria-label={searchLabel}
						placeholder={searchLabel}
						className="rounded-lg bg-background pl-9"
					/>
				</div>
				{kind === "models" && <HubFilters filters={filters} />}
				<HubSortSelect value={sort} onChange={filters.setSort} />
			</div>
			{active && (
				<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-[var(--anvil-surface)] px-3 py-2">
					<output className="text-sm">
						<Trans>Downloading</Trans> · {active.id}
					</output>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={cancel.isPending}
						onClick={() => cancel.mutate(active.id)}
					>
						<Trans>Cancel</Trans>
					</Button>
				</div>
			)}
			{problem && (
				<p role="alert" className="text-destructive text-sm">
					{errorMessage(problem)}
				</p>
			)}
			{kind === "datasets" && !query && (
				<CuratedDatasets
					onPreview={setPreviewed}
					onSelect={onSelect}
					selectLabel={selectLabel}
				/>
			)}
			{catalog.isPending ? (
				<div aria-busy="true" className="space-y-2">
					<span className="sr-only">
						<Trans>Loading</Trans>
					</span>
					{["first", "second", "third"].map((item) => (
						<Skeleton key={item} className="h-16 rounded-lg" />
					))}
				</div>
			) : catalog.error ? (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
					<p role="alert" className="text-muted-foreground text-sm">
						{errorMessage(catalog.error)}
					</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => void catalog.refetch()}
					>
						<Trans>Retry</Trans>
					</Button>
				</div>
			) : catalog.data.length === 0 ? (
				<p className="rounded-lg border border-border p-3 text-muted-foreground text-sm">
					<Trans>No results</Trans>
				</p>
			) : (
				<div className="space-y-3">
					{!query && (
						<h2 className="font-medium text-[13px]">
							{provider ? (
								provider.name
							) : kind === "datasets" ? (
								<Trans>More on Hugging Face</Trans>
							) : sort === "trendingScore" ? (
								<Trans>Trending</Trans>
							) : (
								<Trans>Popular models</Trans>
							)}
						</h2>
					)}
					<ul
						className={cn(
							"divide-y divide-border rounded-lg border border-border/70 bg-[var(--anvil-surface)] transition-opacity",
							catalog.isPlaceholderData && "opacity-60",
						)}
					>
						{catalog.data.map((entry) => (
							<HubRow
								key={entry.id}
								kind={kind}
								entry={entry}
								status={downloads.find(({ id }) => id === entry.id)?.status}
								canDownload={!download.isPending}
								onDownload={
									kind === "models"
										? () => download.mutate(entry.id)
										: undefined
								}
								onPreview={
									kind === "datasets" ? () => setPreviewed(entry.id) : undefined
								}
								onSelect={onSelect && (() => onSelect(entry.id))}
								selectLabel={selectLabel}
							/>
						))}
					</ul>
					{kind === "models" && (
						<p className="text-muted-foreground text-xs">
							<Trans>
								Size is the number of parameters. Memory to load is for the
								weights in 16-bit precision. Training needs more, and Anvil
								leaves room for it when it shows what fits this machine.
							</Trans>
						</p>
					)}
				</div>
			)}
			<DatasetPreview
				id={previewed}
				onClose={() => setPreviewed(null)}
				onSelect={onSelect}
				selectLabel={selectLabel}
			/>
		</div>
	);
}
