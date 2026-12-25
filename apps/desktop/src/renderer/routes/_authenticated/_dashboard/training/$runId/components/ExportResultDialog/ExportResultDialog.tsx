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
import type { ReactNode } from "react";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";

type Reason = "not-code" | "maybe-secret" | "large";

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
		| {
				files: { path: string; bytes: number }[];
				leftOut: { path: string; reason: Reason }[];
				hasCode: boolean;
		  }
		| undefined;
	error: string | null;
	isExporting: boolean;
	onExport: () => void;
	onClose: () => void;
}) {
	const formatBytes = useFormatBytes();
	const reasons: Record<Reason, ReactNode> = {
		"not-code": <Trans>Not code</Trans>,
		"maybe-secret": <Trans>Can hold a key</Trans>,
		large: <Trans>Too large</Trans>,
	};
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
					<div className="max-h-72 space-y-4 overflow-y-auto">
						<FileList
							title={
								<Plural
									value={result.files.length}
									one="# file in the folder"
									other="# files in the folder"
								/>
							}
							rows={result.files.map(({ path, bytes }) => ({
								path,
								note: formatBytes(bytes),
							}))}
						/>
						{!result.hasCode && (
							<p className="text-[13px] text-muted-foreground">
								<Trans>
									The folder has no code, because Anvil saved none for this run.
								</Trans>
							</p>
						)}
						{result.leftOut.length > 0 && (
							<FileList
								title={
									<Plural
										value={result.leftOut.length}
										one="# file stays out"
										other="# files stay out"
									/>
								}
								rows={result.leftOut.map(({ path, reason }) => ({
									path,
									note: reasons[reason],
								}))}
							/>
						)}
					</div>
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

function FileList({
	title,
	rows,
}: {
	title: ReactNode;
	rows: { path: string; note: ReactNode }[];
}) {
	return (
		<section>
			<h3 className="mb-1 font-medium text-[13px]">{title}</h3>
			<ul className="text-xs">
				{rows.map(({ path, note }) => (
					<li key={path} className="flex gap-3 py-0.5">
						<span className="min-w-0 flex-1 break-all font-mono">{path}</span>
						<span className="shrink-0 text-muted-foreground tabular-nums">
							{note}
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}
