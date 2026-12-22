import { Trans, useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { LuSearch } from "react-icons/lu";
import { SidebarKbdHint } from "renderer/components/SidebarKbdHint";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { useCommandPaletteToggle } from "../../hooks/useCommandPaletteToggle";

export function SidebarSearchButton({
	compact = false,
}: {
	compact?: boolean;
}) {
	const { t } = useLingui();
	const paletteToggle = useCommandPaletteToggle();
	const shortcutText = useHotkeyDisplay("OPEN_COMMAND_PALETTE").text;
	return (
		<button
			type="button"
			onPointerDown={paletteToggle.onPointerDown}
			onClick={paletteToggle.onClick}
			aria-label={t`Search`}
			className={cn(
				"group flex h-7 items-center rounded-md text-[13px] font-medium text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground",
				compact ? "no-drag size-7 justify-center" : "w-full gap-2 px-2",
			)}
		>
			<LuSearch
				className="size-4 shrink-0 text-muted-foreground"
				strokeWidth={1.5}
			/>
			{!compact && (
				<>
					<span className="flex-1 text-left">
						<Trans>Search</Trans>
					</span>
					{shortcutText !== "Unassigned" && (
						<SidebarKbdHint label={shortcutText} />
					)}
				</>
			)}
		</button>
	);
}
