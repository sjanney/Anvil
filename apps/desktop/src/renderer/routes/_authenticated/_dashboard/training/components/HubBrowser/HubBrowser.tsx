import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Skeleton } from "@superset/ui/skeleton";
import { cn } from "@superset/ui/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { LuSearch } from "react-icons/lu";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { type HubTask, useHubCatalog } from "../../hooks/useHubCatalog";
import { MODEL_PROVIDERS, ModelProviders } from "../ModelProviders";
import { HubRow } from "./components/HubRow";

interface HubBrowserProps {
	kind: "models" | "datasets";
	onSelect?: (id: string) => void;
	initialQuery?: string;
	initialProvider?: string;
	selectLabel?: ReactNode;
	showPlayground?: boolean;
}

const SIZE_LIMITS = [2e9, 10e9, 35e9];

export function HubBrowser({
	kind,
	onSelect,
	initialQuery = "",
	initialProvider,
	selectLabel,
	showPlayground = false,
}: HubBrowserProps) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const [text, setText] = useState(initialQuery);
	const [query, setQuery] = useState(initialQuery);
	const [sort, setSort] = useState<"downloads" | "trendingScore">("downloads");
	const [task, setTask] = useState<HubTask | "all">();
	const [author, setAuthor] = useState(initialProvider);
	const [maxParameters, setMaxParameters] = useState<number>();
	const provider = MODEL_PROVIDERS.find((entry) => entry.author === author);
	const shownTask =
		task ?? (provider?.search || query ? "all" : "text-generation");
	const searchLabel = kind === "models" ? t`Search models` : t`Search`;
	const downloadKey = ["anvil-model-downloads", activeHostUrl];

	useEffect(() => {
		const timer = setTimeout(() => setQuery(text.trim()), 250);
		return () => clearTimeout(timer);
	}, [text]);

	const catalog = useHubCatalog({
		kind,
		query: query || provider?.search,
		sort,
		task: kind === "datasets" || shownTask === "all" ? undefined : shownTask,
		author: provider?.author,
		maxParameters,
	});
	const downloads = useQuery({
		queryKey: downloadKey,
		queryFn: () => client?.anvilRuns.modelDownloads.query() ?? [],
		enabled: !!client && kind === "models",
		refetchInterval: (entry) =>
			entry.state.data?.some(({ status }) => status === "downloading")
				? 1000
				: false,
		retry: false,
	});
	const download = useMutation({
		mutationFn: async (id: string) => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.downloadModel.mutate({ id });
		},
		onSuccess: (data) => cache.setQueryData(downloadKey, data),
	});
	const cancel = useMutation({
		mutationFn: async (id: string) => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.cancelModelDownload.mutate({ id });
		},
		onSuccess: (data) => cache.setQueryData(downloadKey, data),
	});
	const active = downloads.data?.find(({ status }) => status === "downloading");
	const problem = download.error ?? cancel.error;

	return (
		<div className="@container min-w-0 space-y-4">
			{kind === "models" && (
				<ModelProviders
					selected={author ?? null}
					onSelect={(next) => setAuthor(next === author ? undefined : next)}
				/>
			)}
			<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-2">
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
				{kind === "models" && (
					<Select
						value={shownTask}
						onValueChange={(value: HubTask | "all") => setTask(value)}
					>
						<SelectTrigger aria-label={t`Task`}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">
								<Trans>All types</Trans>
							</SelectItem>
							<SelectItem value="text-generation">
								<Trans>Text generation</Trans>
							</SelectItem>
							<SelectItem value="image-text-to-text">
								<Trans>Image and text to text</Trans>
							</SelectItem>
							<SelectItem value="feature-extraction">
								<Trans>Feature extraction</Trans>
							</SelectItem>
							<SelectItem value="text-to-image">
								<Trans>Text to image</Trans>
							</SelectItem>
						</SelectContent>
					</Select>
				)}
				{kind === "models" && (
					<Select
						value={String(maxParameters ?? "any")}
						onValueChange={(value) =>
							setMaxParameters(value === "any" ? undefined : Number(value))
						}
					>
						<SelectTrigger aria-label={t`Model size`}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="any">
								<Trans>Any size</Trans>
							</SelectItem>
							{SIZE_LIMITS.map((limit) => (
								<SelectItem key={limit} value={String(limit)}>
									<Trans>
										Up to {formatNumber(limit, { notation: "compact" })}
									</Trans>
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
				<Select
					value={sort}
					onValueChange={(value: "downloads" | "trendingScore") =>
						setSort(value)
					}
				>
					<SelectTrigger aria-label={t`Sort by`}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="downloads">
							<Trans>Downloads</Trans>
						</SelectItem>
						<SelectItem value="trendingScore">
							<Trans>Trending</Trans>
						</SelectItem>
					</SelectContent>
				</Select>
			</div>
			{active && (
				<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-2">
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
			{catalog.isPending ? (
				<div aria-busy="true" className="space-y-2">
					<span className="sr-only">
						<Trans>Loading</Trans>
					</span>
					{["first", "second", "third"].map((item) => (
						<Skeleton key={item} className="h-16 rounded-xl" />
					))}
				</div>
			) : catalog.error ? (
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4">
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
				<p className="rounded-xl border border-border p-4 text-muted-foreground text-sm">
					<Trans>No results</Trans>
				</p>
			) : (
				<div className="space-y-3">
					{kind === "models" && !query && (
						<h2 className="font-medium text-base">
							{provider ? (
								provider.name
							) : sort === "downloads" ? (
								<Trans>Popular models</Trans>
							) : (
								<Trans>Trending</Trans>
							)}
						</h2>
					)}
					<ul
						className={cn(
							"divide-y divide-border rounded-xl border border-border bg-card transition-opacity",
							catalog.isPlaceholderData && "opacity-60",
						)}
					>
						{catalog.data.map((entry) => (
							<HubRow
								key={entry.id}
								kind={kind}
								entry={entry}
								status={
									downloads.data?.find(({ id }) => id === entry.id)?.status
								}
								canDownload={!active && !download.isPending}
								onDownload={
									kind === "models"
										? () => download.mutate(entry.id)
										: undefined
								}
								onSelect={onSelect && (() => onSelect(entry.id))}
								selectLabel={selectLabel}
								readyAction={
									showPlayground ? (
										<Button asChild variant="ghost" size="sm">
											<Link
												to="/training/playground"
												search={{ model: entry.id }}
											>
												<Trans>Playground</Trans>
											</Link>
										</Button>
									) : undefined
								}
							/>
						))}
					</ul>
					{kind === "models" && (
						<p className="text-muted-foreground text-xs">
							<Trans>
								Size is the number of parameters. Memory is what the model needs
								to load in 16-bit precision. Training needs more.
							</Trans>
						</p>
					)}
				</div>
			)}
		</div>
	);
}
