import { Trans } from "@lingui/react/macro";
import { isPaidPlanTier } from "@superset/shared/billing";
import {
	DropdownMenuItem,
	DropdownMenuShortcut,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from "@superset/ui/dropdown-menu";
import { useNavigate } from "@tanstack/react-router";
import {
	HiOutlineBookOpen,
	HiOutlineQuestionMarkCircle,
} from "react-icons/hi2";
import { LuKeyboard } from "react-icons/lu";
import { useCurrentPlan } from "renderer/hooks/useCurrentPlan";
import { useHotkeyDisplay } from "renderer/hotkeys";

import { useGettingStartedStore } from "renderer/stores/getting-started";

export function HelpSubMenu() {
	const navigate = useNavigate();
	const { plan, isReady } = useCurrentPlan();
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
				{isReady && isPaidPlanTier(plan) && (
					<DropdownMenuItem
						onSelect={() => useGettingStartedStore.getState().show()}
					>
						<HiOutlineBookOpen className="h-4 w-4" />
						<Trans>Get the best out of Pro</Trans>
					</DropdownMenuItem>
				)}
				{/* ANVIL: no links to Paradev support, docs or community. */}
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
