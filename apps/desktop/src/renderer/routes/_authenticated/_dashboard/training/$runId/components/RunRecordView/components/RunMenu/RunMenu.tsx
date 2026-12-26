import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import {
	LuArchive,
	LuArchiveRestore,
	LuCloudUpload,
	LuEllipsis,
	LuFolderOpen,
	LuFolderOutput,
	LuGitBranch,
	LuPin,
	LuPinOff,
	LuTag,
	LuTrash2,
} from "react-icons/lu";

export interface RunMenuLabels {
	isPinned: boolean;
	isArchived: boolean;
	onEdit: () => void;
	onPin: (isPinned: boolean) => void;
	onArchive: (isArchived: boolean) => void;
}

export function RunMenu({
	canDelete,
	labels,
	onOpenFolder,
	onCreateBranch,
	onExport,
	onUpload,
	onDelete,
}: {
	canDelete: boolean;
	labels?: RunMenuLabels;
	onOpenFolder: () => void;
	/** Without it, Anvil has no saved code for the run. */
	onCreateBranch?: () => void;
	onExport?: () => void;
	onUpload?: () => void;
	onDelete: () => void;
}) {
	const { t } = useLingui();
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					type="button"
					size="icon-sm"
					variant="ghost"
					aria-label={t`More run actions`}
				>
					<LuEllipsis aria-hidden />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				{labels && (
					<>
						<DropdownMenuItem onSelect={labels.onEdit}>
							<LuTag aria-hidden />
							<Trans>Name and tags</Trans>
						</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => labels.onPin(!labels.isPinned)}>
							{labels.isPinned ? (
								<LuPinOff aria-hidden />
							) : (
								<LuPin aria-hidden />
							)}
							{labels.isPinned ? <Trans>Unpin</Trans> : <Trans>Pin</Trans>}
						</DropdownMenuItem>
						{canDelete && (
							<DropdownMenuItem
								onSelect={() => labels.onArchive(!labels.isArchived)}
							>
								{labels.isArchived ? (
									<LuArchiveRestore aria-hidden />
								) : (
									<LuArchive aria-hidden />
								)}
								{labels.isArchived ? (
									<Trans context="training run">Unarchive</Trans>
								) : (
									<Trans context="training run">Archive</Trans>
								)}
							</DropdownMenuItem>
						)}
						<DropdownMenuSeparator />
					</>
				)}
				<DropdownMenuItem onSelect={onOpenFolder}>
					<LuFolderOpen aria-hidden />
					<Trans>Open folder</Trans>
				</DropdownMenuItem>
				{onCreateBranch && (
					<DropdownMenuItem onSelect={onCreateBranch}>
						<LuGitBranch aria-hidden />
						<Trans>Create branch</Trans>
					</DropdownMenuItem>
				)}
				{onExport && (
					<DropdownMenuItem onSelect={onExport}>
						<LuFolderOutput aria-hidden />
						<Trans>Export result</Trans>
					</DropdownMenuItem>
				)}
				{onUpload && (
					<DropdownMenuItem onSelect={onUpload}>
						<LuCloudUpload aria-hidden />
						<Trans>Upload to Hugging Face</Trans>
					</DropdownMenuItem>
				)}
				{canDelete && (
					<DropdownMenuItem variant="destructive" onSelect={onDelete}>
						<LuTrash2 aria-hidden />
						<Trans>Delete run</Trans>
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
