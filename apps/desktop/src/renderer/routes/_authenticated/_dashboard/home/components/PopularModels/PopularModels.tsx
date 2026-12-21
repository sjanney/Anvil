import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { Link } from "@tanstack/react-router";
import { LuArrowUpRight, LuDownload } from "react-icons/lu";
import { ModelIcon } from "../../../components/ModelIcon";
import { useHubCatalog } from "../../../training/hooks/useHubCatalog";

export function PopularModels() {
	const { formatNumber } = useFormat();
	const models = useHubCatalog();

	return (
		<section className="@container min-w-0 space-y-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h2 className="font-medium text-xl tracking-tight">
					<Trans>Popular models</Trans>
				</h2>
				<Button asChild variant="ghost" size="sm" className="rounded-full">
					<Link to="/training/models">
						<Trans>View all</Trans>
						<LuArrowUpRight aria-hidden />
					</Link>
				</Button>
			</div>
			{models.isPending ? (
				<Skeleton className="h-18 rounded-xl" />
			) : models.isError || !models.data.length ? (
				<div className="rounded-xl border border-border p-4 text-muted-foreground text-sm">
					<Trans>No results</Trans>
				</div>
			) : (
				<ul className="grid grid-cols-1 gap-3 @min-[460px]:grid-cols-2">
					{models.data.slice(0, 4).map(({ id, downloads }) => (
						<li key={id} className="min-w-0">
							<Link
								to="/training/models"
								search={{ q: id }}
								className="flex h-full min-h-18 items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm hover:bg-fill-hover"
							>
								<ModelIcon id={id} />
								<div className="min-w-0 space-y-1">
									<p className="truncate font-medium" title={id}>
										{id.split("/").at(-1)}
									</p>
									<p className="truncate text-muted-foreground text-xs">
										{id.split("/")[0]}
									</p>
									<p className="flex items-center gap-1 text-muted-foreground text-xs">
										<LuDownload aria-hidden className="size-3" />
										{formatNumber(downloads, { notation: "compact" })}
										<span className="sr-only">
											<Trans>Downloads</Trans>
										</span>
									</p>
								</div>
							</Link>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
