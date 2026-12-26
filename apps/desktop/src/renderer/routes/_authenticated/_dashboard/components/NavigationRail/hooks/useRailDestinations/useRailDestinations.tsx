import { useLingui } from "@lingui/react/macro";
import { FEATURE_FLAGS } from "@superset/shared/constants";
import { useFeatureFlagEnabled } from "posthog-js/react";
import type { ComponentType } from "react";
import {
	LuActivity,
	LuBoxes,
	LuFlaskConical,
	LuServer,
	LuUsers,
} from "react-icons/lu";
import { PiChatsCircle, PiClockClockwise } from "react-icons/pi";
import { TbGitPullRequest, TbNote, TbStack2 } from "react-icons/tb";
import { VscExtensions } from "react-icons/vsc";
import { env } from "renderer/env.renderer";
import { isHostedOnlyDestination } from "renderer/lib/anvil-hosted-only";
import { useUnreadChatCount } from "renderer/routes/_authenticated/_dashboard/chats/hooks/useUnreadChatCount";
import type { useDashboardNavigation } from "renderer/routes/_authenticated/_dashboard/hooks/useDashboardNavigation";
import { useFailedAutomations } from "renderer/routes/_authenticated/_dashboard/hooks/useFailedAutomations";
// ANVIL: what waits for a person marks the Runs icon.
import { useNeedsYou } from "renderer/routes/_authenticated/_dashboard/hooks/useNeedsYou";
import { SolarCheckCircleIcon } from "../../components/SolarCheckCircleIcon";
import {
	isRailDestinationPinned,
	type RailDestinationId,
	resolveRailOrder,
	useRailPinsStore,
} from "../../stores/railPinsStore";

export interface RailDestination {
	id: RailDestinationId;
	label: string;
	alertLabel?: string;
	alertClassName?: string;
	/** ANVIL: shown in place of the dot. */
	alertCount?: number;
	icon: ComponentType<{ className?: string; strokeWidth?: number }>;
	isIconFilled?: boolean;
	isActive: boolean;
	isPinned: boolean;
	onClick: () => void;
}

export function useRailDestinations(
	navigation: ReturnType<typeof useDashboardNavigation>,
): RailDestination[] {
	const { t } = useLingui();
	const pinOverrides = useRailPinsStore((state) => state.pinOverrides);
	const railOrder = resolveRailOrder(useRailPinsStore((state) => state.order));
	const isChannelsEnabled =
		useFeatureFlagEnabled(FEATURE_FLAGS.CHANNELS) === true;
	// `?? false`: the hook returns undefined until PostHog flags resolve.
	// Dev builds bypass the flag — the local dev account isn't in the
	// @superset.sh release condition.
	const isPluginsEnabled =
		(useFeatureFlagEnabled(FEATURE_FLAGS.PLUGINS) ?? false) ||
		env.NODE_ENV === "development";
	const { myFailedCount } = useFailedAutomations();
	const unreadChats = useUnreadChatCount();
	const { count: waitingCount } = useNeedsYou(); // ANVIL:

	const destinations: (Omit<RailDestination, "isPinned"> & {
		isAvailable?: boolean;
	})[] = [
		{
			id: "workspaces",
			label: t({ message: "All workspaces" }),
			icon: TbStack2,
			isActive: navigation.isWorkspacesOpen,
			onClick: navigation.openWorkspaces,
		},
		{
			id: "training",
			label: t({ message: "Runs", context: "training section" }),
			// ANVIL:
			alertLabel:
				waitingCount > 0
					? t({ message: `Runs (${waitingCount} waiting for you)` })
					: undefined,
			alertCount: waitingCount,
			alertClassName: "bg-highlight",
			icon: LuActivity,
			isActive: navigation.isTrainingOpen,
			onClick: navigation.openTraining,
		},
		{
			id: "models",
			label: t`Models`,
			icon: LuBoxes,
			isActive: navigation.isModelsOpen,
			onClick: navigation.openModels,
		},
		{
			id: "test",
			label: t({ message: "Test", context: "training section" }),
			icon: LuFlaskConical,
			isActive: navigation.isTestOpen,
			onClick: navigation.openTest,
		},
		{
			id: "compute",
			label: t`Compute`,
			icon: LuServer,
			isActive: navigation.isComputeOpen,
			onClick: navigation.openCompute,
		},
		{
			id: "teams",
			label: t`Teams`,
			icon: LuUsers,
			isActive: navigation.isTeamsOpen,
			onClick: navigation.openTeams,
		},
		{
			id: "chat",
			label: t({ message: "Chat" }),
			alertLabel:
				unreadChats > 0
					? t({ message: `Chat (${unreadChats} unread)` })
					: undefined,
			alertClassName: "bg-highlight",
			icon: PiChatsCircle,
			isIconFilled: true,
			isActive: navigation.isChannelsOpen,
			onClick: navigation.openChannels,
			isAvailable: isChannelsEnabled,
		},
		{
			id: "pages",
			label: t({ message: "Pages" }),
			icon: TbNote,
			isActive: navigation.isPagesOpen,
			onClick: navigation.openPages,
		},
		{
			id: "plugins",
			label: t({ message: "Plugins" }),
			icon: VscExtensions,
			isIconFilled: true,
			isActive: navigation.isPluginsOpen,
			onClick: navigation.openPlugins,
			isAvailable: isPluginsEnabled,
		},
		{
			id: "automations",
			label: t({ message: "Automations" }),
			alertLabel:
				myFailedCount > 0
					? t({ message: `Automations (${myFailedCount} failing)` })
					: undefined,
			icon: PiClockClockwise,
			isIconFilled: true,
			isActive: navigation.isAutomationsOpen,
			onClick:
				myFailedCount > 0
					? navigation.openFailedAutomations
					: navigation.openAutomations,
		},
		{
			id: "tasks",
			label: t({ message: "Tasks" }),
			icon: SolarCheckCircleIcon,
			isActive: navigation.isTasksOpen,
			onClick: navigation.openTasks,
		},
		{
			id: "pullRequests",
			label: t({ message: "Pull requests" }),
			icon: TbGitPullRequest,
			isActive: navigation.isPullRequestsOpen,
			onClick: navigation.openPullRequests,
		},
	];

	return destinations
		.filter(({ isAvailable = true }) => isAvailable)
		.filter(({ id }) => !isHostedOnlyDestination(id)) // ANVIL
		.sort((a, b) => railOrder.indexOf(a.id) - railOrder.indexOf(b.id))
		.map(({ isAvailable: _isAvailable, ...destination }) => ({
			...destination,
			isPinned: isRailDestinationPinned(pinOverrides, destination.id),
		}));
}
