import { Plural, Trans } from "@lingui/react/macro";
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
import type { ComponentProps } from "react";
import { ResultFiles } from "../ResultFiles";

/** Shows what another person would get, before Anvil writes the folder. */
export function ExportResultDialog({
	runName,
	result,
	error,
	isExporting,
	onExport,
	onClose,
}: {
	runName: string;
	/** Undefined while it loads. */
	result:
		| (Pick<ComponentProps<typeof ResultFiles>, "files" | "leftOut"> & {
				hasCode: boolean;
		  })
		| undefined;
	error: string | null;
	isExporting: boolean;
	onExport: () => void;
	onClose: () => void;
}) {
	return (
		<Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>
						<Trans>Export result</Trans>
					</DialogTitle>
					<DialogDescription className="break-words">
						{runName}
					</DialogDescription>
				</DialogHeader>
				<p className="text-[13px] text-muted-foreground">
					<Trans>
						Anvil makes a folder that shows how this run was made. Read it
						before you share it, because the search for keys can miss one.
						Nothing is uploaded.
					</Trans>
				</p>
				{error ? (
					<p role="alert" className="text-[13px] text-destructive">
						{error}
					</p>
				) : result ? (
					<ResultFiles
						title={
							<Plural
								value={result.files.length}
								one="# file in the folder"
								other="# files in the folder"
							/>
						}
						files={result.files}
						leftOut={result.leftOut}
						note={
							!result.hasCode && (
								<p className="text-[13px] text-muted-foreground">
									<Trans>
										The folder has no code, because Anvil saved none for this
										run.
									</Trans>
								</p>
							)
						}
					/>
				) : (
					<Skeleton className="h-32 w-full" />
				)}
				<DialogFooter>
					<Button type="button" variant="outline" onClick={onClose}>
						<Trans>Cancel</Trans>
					</Button>
					<Button
						type="button"
						disabled={!result || isExporting}
						onClick={onExport}
					>
						<Trans>Export and open folder</Trans>
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
