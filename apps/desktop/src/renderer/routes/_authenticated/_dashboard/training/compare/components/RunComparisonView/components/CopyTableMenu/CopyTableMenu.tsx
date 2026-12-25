import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@superset/ui/dropdown-menu";
import { toast } from "@superset/ui/sonner";
import { LuCheck, LuCopy } from "react-icons/lu";
import { useCopyToClipboard } from "renderer/hooks/useCopyToClipboard";
import { formatTable, type TableFormat } from "../../utils/formatTable";

export function CopyTableMenu({ rows }: { rows: string[][] }) {
	const { t } = useLingui();
	const { copyToClipboard, copied } = useCopyToClipboard();
	const copy = (format: TableFormat) =>
		void copyToClipboard(formatTable(rows, format)).catch(() =>
			toast.error(t`Could not copy to the clipboard`),
		);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button size="xs" variant="ghost">
					{copied ? <LuCheck aria-hidden /> : <LuCopy aria-hidden />}
					{copied ? <Trans>Copied</Trans> : <Trans>Copy table</Trans>}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem onSelect={() => copy("csv")}>
					<Trans>Copy as CSV</Trans>
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => copy("markdown")}>
					<Trans>Copy as Markdown</Trans>
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => copy("latex")}>
					<Trans>Copy as LaTeX</Trans>
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
