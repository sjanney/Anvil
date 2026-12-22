import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { Skeleton } from "@superset/ui/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@superset/ui/table";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export function DatasetPreview({
	id,
	onClose,
	onSelect,
	selectLabel,
}: {
	id: string | null;
	onClose: () => void;
	onSelect?: (id: string) => void;
	selectLabel?: ReactNode;
}) {
	const { activeHostUrl, client } = useAnvilHost();
	const preview = useQuery({
		queryKey: ["anvil-dataset-preview", activeHostUrl, id],
		queryFn: () =>
			client && id ? client.anvilRuns.datasetPreview.query({ id }) : null,
		enabled: !!client && id !== null,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});
	return (
		<Dialog
			open={id !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
		>
			<DialogContent className="max-h-[85vh] overflow-y-auto rounded-2xl sm:max-w-3xl">
				<DialogHeader>
					<DialogTitle className="break-all">{id}</DialogTitle>
					<DialogDescription>
						<Trans>The first rows of this dataset.</Trans>
					</DialogDescription>
				</DialogHeader>
				{preview.isPending ? (
					<Skeleton className="h-48 rounded-lg" />
				) : preview.error ? (
					<p role="alert" className="text-muted-foreground text-sm">
						{errorMessage(preview.error)}
					</p>
				) : preview.data ? (
					<div className="overflow-x-auto rounded-lg border border-border">
						<Table>
							<TableHeader>
								<TableRow>
									{preview.data.columns.map((column) => (
										<TableHead key={column}>{column}</TableHead>
									))}
								</TableRow>
							</TableHeader>
							<TableBody>
								{preview.data.rows.map((row) => (
									<TableRow key={row.join("\n")}>
										{preview.data?.columns.map((column, index) => (
											<TableCell
												key={column}
												className="min-w-40 max-w-80 whitespace-normal align-top text-xs"
											>
												<span className="line-clamp-5 select-text whitespace-pre-wrap break-words">
													{row[index]}
												</span>
											</TableCell>
										))}
									</TableRow>
								))}
							</TableBody>
						</Table>
					</div>
				) : null}
				{onSelect && id && (
					<DialogFooter>
						<Button type="button" size="sm" onClick={() => onSelect(id)}>
							{selectLabel ?? <Trans>Select</Trans>}
						</Button>
					</DialogFooter>
				)}
			</DialogContent>
		</Dialog>
	);
}
