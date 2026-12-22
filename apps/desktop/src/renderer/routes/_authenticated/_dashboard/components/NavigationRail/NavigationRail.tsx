import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { LuMessageSquarePlus, LuSettings } from "react-icons/lu";
import { TbSmartHome } from "react-icons/tb";
import { AnvilMark } from "renderer/components/AnvilMark";
import { SupersetLogo } from "renderer/components/SupersetLogo";
import { useOpenNewSession } from "renderer/hooks/useOpenNewWorkspace";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { RailButton } from "renderer/routes/_authenticated/_dashboard/components/RailButton";
import { OrganizationDropdown } from "renderer/routes/_authenticated/_dashboard/components/TopBar/components/OrganizationDropdown";
import { useDashboardNavigation } from "renderer/routes/_authenticated/_dashboard/hooks/useDashboardNavigation";
import { useNewWorkspaceDraftStore } from "renderer/stores/new-workspace-draft";
import { PinnableRailButton } from "./components/PinnableRailButton";
import { RailMoreMenu } from "./components/RailMoreMenu";
import { RailUsage } from "./components/RailUsage";
import { useRailDestinations } from "./hooks/useRailDestinations";

export const NAVIGATION_RAIL_WIDTH = 52;

/** The window's left column: one icon per section, with updates and the account at the foot. */
export function NavigationRail({ expanded = false }: { expanded?: boolean }) {
	const { t } = useLingui();
	const navigation = useDashboardNavigation();
	const navigate = useNavigate();
	const openNewSession = useOpenNewSession();
	const destinations = useRailDestinations(navigation);
	const openSettings = () =>
		void navigate({
			to: useAnvilDemoStore.getState().demo
				? "/settings/behavior"
				: "/settings/account",
		});

	return (
		<nav
			aria-label={t({ message: "Sections" })}
			className={cn(
				"flex min-h-0 shrink-0 flex-col [&>*]:shrink-0",
				expanded
					? "gap-0.5 border-b border-border px-2.5 pt-2.5 pb-3"
					: "hide-scrollbar items-center gap-1.5 overflow-y-auto pt-1 pb-2",
			)}
			style={expanded ? undefined : { width: NAVIGATION_RAIL_WIDTH }}
		>
			{expanded ? (
				<div className="flex px-2 pt-0.5 pb-3">
					<SupersetLogo className="h-5 w-auto" />
				</div>
			) : (
				<AnvilMark className="mb-1 size-7" />
			)}
			<RailButton
				label={t`New chat`}
				primary
				icon={LuMessageSquarePlus}
				expanded={expanded}
				isActive={navigation.isNewChatOpen}
				onClick={() => {
					if (!useAnvilDemoStore.getState().demo)
						useNewWorkspaceDraftStore.getState().resetDraft();
					openNewSession();
				}}
			/>
			<RailButton
				label={t`Home`}
				expanded={expanded}
				icon={TbSmartHome}
				isActive={navigation.isHomeOpen}
				onClick={navigation.openHome}
			/>
			{destinations
				.filter((destination) => destination.isPinned || destination.isActive)
				.map((destination) => (
					<PinnableRailButton
						key={destination.id}
						destination={destination}
						expanded={expanded}
					/>
				))}
			{expanded && (
				<RailButton
					expanded
					label={t`Settings`}
					icon={LuSettings}
					onClick={openSettings}
				/>
			)}
			<RailMoreMenu
				expanded={expanded}
				destinations={destinations}
				isActive={
					navigation.isChannelsOpen &&
					!destinations.some((destination) => destination.id === "chat")
				}
			/>
			{!expanded && (
				<div className="mt-auto flex flex-col items-center gap-1.5">
					<RailButton
						label={t`Settings`}
						icon={LuSettings}
						onClick={openSettings}
					/>
					<RailUsage />
					<OrganizationDropdown variant="rail" />
				</div>
			)}
		</nav>
	);
}
