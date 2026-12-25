import { Trans } from "@lingui/react/macro";
import {
	DropdownMenuItem,
	DropdownMenuShortcut,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from "@superset/ui/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import { HiOutlineQuestionMarkCircle } from "react-icons/hi2";
import { LuCompass, LuKeyboard } from "react-icons/lu";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { useAnvilTourStore } from "renderer/routes/_authenticated/components/AnvilTour/stores/anvilTourStore";

export function HelpSubMenu() {
	const navigate = useNavigate();
	const openTour = useAnvilTourStore((state) => state.open);
	const shortcutsHotkey = useHotkeyDisplay("SHOW_HOTKEYS").text;
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger>
				<HiOutlineQuestionMarkCircle className="h-4 w-4" />
				<span>
					<Trans>Help</Trans>
				</span>
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent className="w-56">
				{/* ANVIL: no Paradev support, docs, community or Pro checklist. */}
				<DropdownMenuItem onSelect={openTour}>
					<LuCompass className="h-4 w-4" />
					<Trans>Tour of Anvil</Trans>
				</DropdownMenuItem>
				<DropdownMenuItem
					onSelect={() => navigate({ to: "/settings/keyboard" })}
				>
					<LuKeyboard className="h-4 w-4" />
					<Trans>Keyboard Shortcuts</Trans>
					{shortcutsHotkey !== "Unassigned" && (
						<DropdownMenuShortcut>{shortcutsHotkey}</DropdownMenuShortcut>
					)}
				</DropdownMenuItem>
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}
