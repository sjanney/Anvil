import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { LuEllipsis, LuFolderOpen, LuTrash2 } from "react-icons/lu";

export function RunMenu({
	canDelete,
	onOpenFolder,
	onDelete,
}: {
	canDelete: boolean;
	onOpenFolder: () => void;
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
				<DropdownMenuItem onSelect={onOpenFolder}>
					<LuFolderOpen aria-hidden />
					<Trans>Open folder</Trans>
				</DropdownMenuItem>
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
