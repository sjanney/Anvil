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
import type { ReactNode } from "react";
import { useDatasetPreview } from "../../../../hooks/useDatasetPreview";
import { DatasetRows } from "../../../DatasetRows";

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
	const preview = useDatasetPreview(id);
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
						<DatasetRows
							columns={preview.data.columns}
							rows={preview.data.rows}
						/>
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
