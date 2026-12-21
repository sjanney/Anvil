import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useFormat } from "@superset/i18n/use-format";
import { Badge } from "@superset/ui/badge";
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
import { useEffect, useState } from "react";
import { LuArrowUpRight, LuDownload, LuLock, LuSearch } from "react-icons/lu";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { ModelIcon } from "../../../components/ModelIcon";
import { type HubTask, useHubCatalog } from "../../hooks/useHubCatalog";

interface HubBrowserProps {
	kind: "models" | "datasets";
	onSelect?: (id: string) => void;
	initialQuery?: string;
}

export function HubBrowser({
	kind,
	onSelect,
	initialQuery = "",
}: HubBrowserProps) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const [text, setText] = useState(initialQuery);
	const [query, setQuery] = useState(initialQuery);
	const [sort, setSort] = useState<"downloads" | "trendingScore">("downloads");
	const [task, setTask] = useState<HubTask | "all">("all");
	const searchLabel = kind === "models" ? t`Search models` : t`Search`;
	const downloadKey = ["anvil-model-downloads", activeHostUrl];

	useEffect(() => {
		const timer = setTimeout(() => setQuery(text.trim()), 250);
		return () => clearTimeout(timer);
	}, [text]);

	const catalog = useHubCatalog({
		kind,
		query,
		sort,
		task: task === "all" ? undefined : task,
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
						value={task}
						onValueChange={(value: typeof task) => setTask(value)}
					>
						<SelectTrigger aria-label={t`Task`} className="rounded-full">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">
								<Trans>All</Trans>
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
				<Select
					value={sort}
					onValueChange={(value: "downloads" | "trendingScore") =>
						setSort(value)
					}
				>
					<SelectTrigger aria-label={t`Sort by`} className="rounded-full">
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
					{kind === "models" && !query && task === "all" && (
						<h2 className="font-medium text-lg">
							{sort === "downloads" ? (
								<Trans>Popular models</Trans>
							) : (
								<Trans>Trending</Trans>
							)}
						</h2>
					)}
					<ul
						className={cn(
							"grid",
							onSelect || kind === "datasets"
								? "divide-y divide-border rounded-xl border border-border bg-card"
								: "gap-3 @min-[690px]:grid-cols-2 @min-[1150px]:grid-cols-3",
						)}
					>
						{catalog.data.map((item) => {
							const status = downloads.data?.find(
								({ id }) => id === item.id,
							)?.status;
							const url = new URL(
								kind === "datasets" ? `/datasets/${item.id}` : `/${item.id}`,
								"https://huggingface.co",
							);
							return (
								<li
									key={item.id}
									className={cn(
										"min-w-0 gap-3 p-3.5",
										onSelect || kind === "datasets"
											? "flex flex-wrap items-center justify-between"
											: "grid grid-rows-[1fr_auto] rounded-xl border border-border bg-card",
									)}
								>
									<div className="flex min-w-0 flex-1 items-center gap-3">
										{kind === "models" && <ModelIcon id={item.id} />}
										<div className="min-w-0 space-y-1">
											<a
												href={url.toString()}
												target="_blank"
												rel="noreferrer"
												className="inline-flex max-w-full items-center gap-1.5 font-medium text-sm hover:underline"
											>
												<span className="truncate">{item.id}</span>
												<LuArrowUpRight
													aria-hidden
													className="size-3.5 shrink-0"
												/>
											</a>
											<div className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
												{item.task && (
													<Badge variant="secondary">{item.task}</Badge>
												)}
												<span className="inline-flex items-center gap-1">
													<LuDownload aria-hidden className="size-3" />
													{formatNumber(item.downloads)}{" "}
													<span className="sr-only">
														<Trans>Downloads</Trans>
													</span>
												</span>
												{item.gated && (
													<Badge variant="outline">
														<LuLock aria-hidden className="size-3" />
														<Trans>Request access</Trans>
													</Badge>
												)}
											</div>
											{status === "unavailable" && (
												<p className="text-muted-foreground text-xs">
													<Trans>
														Model downloads require Python 3 and
														huggingface_hub.
													</Trans>
												</p>
											)}
											{status === "access-required" && (
												<p className="text-muted-foreground text-xs">
													<Trans>
														Sign in with Hugging Face and request access to this
														model.
													</Trans>
												</p>
											)}
											{status === "failed" && (
												<p className="text-destructive text-xs">
													<Trans>Download failed</Trans>
												</p>
											)}
										</div>
									</div>
									<div className="flex flex-wrap items-center gap-2">
										{kind === "models" && status === "downloaded" && (
											<Badge variant="success">
												<Trans>Ready</Trans>
											</Badge>
										)}
										{kind === "models" && status !== "downloaded" && (
											<Button
												type="button"
												variant="outline"
												size="sm"
												className="rounded-full"
												disabled={!!active || download.isPending}
												onClick={() => download.mutate(item.id)}
											>
												{status === "downloading" ? (
													<Trans>Downloading</Trans>
												) : (
													<Trans>Download</Trans>
												)}
											</Button>
										)}
										{!onSelect && status === "downloaded" && (
											<Button
												asChild
												variant="outline"
												size="sm"
												className="rounded-full"
											>
												<Link
													to="/training/playground"
													search={{ model: item.id }}
												>
													<Trans>Playground</Trans>
												</Link>
											</Button>
										)}
										{onSelect && (
											<Button
												type="button"
												size="sm"
												className="rounded-full"
												onClick={() => onSelect(item.id)}
											>
												<Trans>Select</Trans>
											</Button>
										)}
									</div>
								</li>
							);
						})}
					</ul>
				</div>
			)}
		</div>
	);
}
