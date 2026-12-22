import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { alert } from "@superset/ui/atoms/Alert";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { Link } from "@tanstack/react-router";
import { LuTrash2 } from "react-icons/lu";
import { ModelIcon } from "../../../../components/ModelIcon";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import { useModelDownloads } from "../../../hooks/useModelDownloads";

export function DownloadedModels({
	onUseAsBase,
}: {
	onUseAsBase: (id: string) => void;
}) {
	const { t } = useLingui();
	const formatBytes = useFormatBytes();
	const { downloads, isLoading, problem, remove } = useModelDownloads();
	const models = downloads
		.filter(({ status }) => status === "downloaded")
		.toSorted((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0));
	const total = models.reduce(
		(sum, { sizeBytes }) => sum + (sizeBytes ?? 0),
		0,
	);

	const confirmRemove = (id: string, sizeBytes: number | null) =>
		alert({
			title: t`Delete this model?`,
			description:
				sizeBytes === null
					? t`${id} will be removed from the Hugging Face cache on this machine. Other tools that use it must download it again.`
					: t`${id} will be removed from the Hugging Face cache on this machine, which frees ${formatBytes(sizeBytes)}. Other tools that use it must download it again.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Delete`,
					variant: "destructive",
					onClick: () => remove.mutate(id),
				},
			],
		});

	if (isLoading) return <Skeleton className="h-28 rounded-xl" />;
	return (
		<div className="space-y-3">
			{problem && (
				<p role="alert" className="text-destructive text-sm">
					{errorMessage(problem)}
				</p>
			)}
			{models.length === 0 ? (
				<p className="rounded-xl border border-border bg-card p-4 text-muted-foreground text-sm">
					<Trans>No models on this machine yet.</Trans>
				</p>
			) : (
				<>
					<p className="text-muted-foreground text-sm">
						<Trans>{formatBytes(total)} in the Hugging Face cache</Trans>
					</p>
					<ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
						{models.map(({ id, sizeBytes, textGeneration }) => (
							<li
								key={id}
								className="flex min-w-0 flex-wrap items-center gap-3 px-4 py-3"
							>
								<ModelIcon id={id} />
								<span className="min-w-40 flex-1">
									<span className="block truncate font-medium text-sm">
										{id}
									</span>
									<span className="block text-muted-foreground text-xs tabular-nums">
										{sizeBytes === null ? "—" : formatBytes(sizeBytes)}
									</span>
								</span>
								{textGeneration && (
									<>
										<Button asChild variant="ghost" size="sm">
											<Link to="/training/playground" search={{ model: id }}>
												<Trans>Try it</Trans>
											</Link>
										</Button>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => onUseAsBase(id)}
										>
											<Trans>Use as base</Trans>
										</Button>
									</>
								)}
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t`Delete ${id}`}
									disabled={remove.isPending}
									onClick={() => confirmRemove(id, sizeBytes)}
								>
									<LuTrash2 aria-hidden />
								</Button>
							</li>
						))}
					</ul>
				</>
			)}
		</div>
	);
}
