import { Plural, Trans } from "@lingui/react/macro";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@superset/ui/collapsible";
import { LuChevronRight } from "react-icons/lu";
import { useFormatBytes } from "renderer/routes/_authenticated/_dashboard/hooks/useFormatBytes";

export interface SavedFilesData {
	files: { path: string; change: "new" | "changed"; sizeBytes: number }[];
	total: number;
	totalBytes: number;
}

/** What a run copied from the project although it is not in a commit. */
export function SavedFiles({
	files,
	total,
	totalBytes,
	isPreview,
}: SavedFilesData & {
	/** The run did not start yet. */
	isPreview?: boolean;
}) {
	const formatBytes = useFormatBytes();
	const shown = files.length;
	if (total === 0) return null;
	return (
		<Collapsible className="text-[13px]">
			<CollapsibleTrigger className="group flex items-center gap-1.5 text-muted-foreground hover:text-foreground">
				<LuChevronRight
					aria-hidden
					className="size-3.5 transition-transform group-data-[state=open]:rotate-90"
				/>
				<span>
					{isPreview ? (
						<Plural
							value={total}
							one="Anvil will save # uncommitted file with this run"
							other="Anvil will save # uncommitted files with this run"
						/>
					) : (
						<Plural
							value={total}
							one="# uncommitted file saved with this run"
							other="# uncommitted files saved with this run"
						/>
					)}
					{` · ${formatBytes(totalBytes)}`}
				</span>
			</CollapsibleTrigger>
			<CollapsibleContent className="space-y-2 pt-2 pl-5">
				<p className="text-muted-foreground">
					<Trans>
						Anvil keeps a copy in the Git folder of this project. If a file
						should not be there, add it to .gitignore before the next run.
					</Trans>
				</p>
				<ul className="max-h-48 overflow-y-auto rounded-lg bg-fill-hover px-3.5 py-2.5">
					{files.map(({ path, change, sizeBytes }) => (
						<li
							key={path}
							className="flex min-w-0 items-center gap-3 leading-5"
						>
							<span
								className="min-w-0 flex-1 truncate font-mono text-xs"
								title={path}
							>
								{path}
							</span>
							<span className="shrink-0 text-muted-foreground text-xs">
								{change === "new" ? (
									<Trans context="file saved with a run">New</Trans>
								) : (
									<Trans context="file saved with a run">Changed</Trans>
								)}
							</span>
							<span className="w-16 shrink-0 text-right text-muted-foreground text-xs tabular-nums">
								{formatBytes(sizeBytes)}
							</span>
						</li>
					))}
				</ul>
				{total > shown && (
					<p className="text-muted-foreground">
						<Trans>Only the first {shown} files are shown.</Trans>
					</p>
				)}
			</CollapsibleContent>
		</Collapsible>
	);
}
