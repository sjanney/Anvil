import { useNavigate, useRouterState } from "@tanstack/react-router";
import { GATED_FEATURES, usePaywall } from "renderer/components/Paywall";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import { useIsChatSection } from "renderer/routes/_authenticated/_dashboard/hooks/useIsChatSection";
import {
	pullRequestsSearchFromFilters,
	usePullRequestsFilterStore,
} from "renderer/routes/_authenticated/_dashboard/pull-requests/stores/pullRequestsFilterStore";
import {
	tasksSearchFromFilters,
	useTasksFilterStore,
} from "renderer/routes/_authenticated/_dashboard/tasks/stores/tasks-filter-state";

const MODELS_PATH = "/training/models";
const TEST_PATHS = ["/training/playground", "/training/evals"];
const COMPUTE_PATH = "/training/compute";
const TEAMS_PATH = "/training/teams";

/** The rail's destinations. Each list screen reopens with the filters it last showed. */
export function useDashboardNavigation() {
	const navigate = useNavigate();
	const pathname = useRouterState({
		select: (state) => state.location.pathname.replace(/\/$/, ""),
	});
	const matchRoute = useMatchRoute();
	const { gateFeature, hasAccess } = usePaywall();
	const cloudUtils = cloudTrpc.useUtils();
	const isChatSection = useIsChatSection();

	// Automations are Pro, but an org that already has some (a downgrade) can
	// still reach the list to pause, edit, or delete them; the page gates the
	// actions that need the plan. A Free org with none meets the paywall here.
	// If the list can't be read the answer is unknown, so let the click
	// through: an empty list page gates every action itself, and a wrong
	// paywall on a downgraded org would be the worse mistake.
	const openAutomations = async () => {
		if (hasAccess(GATED_FEATURES.AUTOMATIONS)) {
			navigate({ to: "/automations" });
			return;
		}
		const automations = await cloudUtils.automation.list
			.fetch()
			.catch(() => null);
		if (automations === null || automations.length > 0) {
			navigate({ to: "/automations" });
			return;
		}
		gateFeature(GATED_FEATURES.AUTOMATIONS, () => {
			navigate({ to: "/automations" });
		});
	};

	return {
		isNewChatOpen: pathname === "/new-workspace",

		isChannelsOpen: isChatSection,
		openChannels: () => navigate({ to: "/chats" }),

		isWorkspacesOpen: !!matchRoute({ to: "/workspaces" }),
		openWorkspaces: () => navigate({ to: "/workspaces" }),

		isTrainingOpen:
			pathname === "/training" ||
			(pathname.startsWith("/training/") &&
				pathname !== COMPUTE_PATH &&
				pathname !== TEAMS_PATH &&
				pathname !== MODELS_PATH &&
				!TEST_PATHS.includes(pathname)),
		openTraining: () => navigate({ to: "/training" }),

		isModelsOpen: pathname === MODELS_PATH,
		openModels: () => navigate({ to: MODELS_PATH }),

		isTestOpen: TEST_PATHS.includes(pathname),
		openTest: () => navigate({ to: "/training/playground" }),

		isComputeOpen: pathname === COMPUTE_PATH,
		openCompute: () => navigate({ to: COMPUTE_PATH }),

		isTeamsOpen: pathname === TEAMS_PATH,
		openTeams: () => navigate({ to: TEAMS_PATH }),

		isAutomationsOpen: !!matchRoute({ to: "/automations", fuzzy: true }),
		openAutomations,
		openFailedAutomations: () =>
			navigate({
				to: "/automations/runs",
				search: { status: "unsuccessful", scope: "mine" },
			}),

		isTasksOpen: !!matchRoute({ to: "/tasks", fuzzy: true }),
		openTasks: () =>
			gateFeature(GATED_FEATURES.TASKS, () => {
				const tasksFilters = useTasksFilterStore.getState();
				navigate({
					to: "/tasks",
					search: tasksSearchFromFilters({
						tab: tasksFilters.tab,
						assignee: tasksFilters.assignee,
						label: tasksFilters.label,
						search: tasksFilters.search,
						typeTab: tasksFilters.typeTab,
						projectFilters: tasksFilters.projectFilters,
						includeClosedIssues: tasksFilters.includeClosedIssues,
					}),
				});
			}),

		isPullRequestsOpen: !!matchRoute({ to: "/pull-requests", fuzzy: true }),
		openPullRequests: () => {
			const pullRequestsFilters = usePullRequestsFilterStore.getState();
			return navigate({
				to: "/pull-requests",
				search: pullRequestsSearchFromFilters({
					search: pullRequestsFilters.search,
					projectFilters: pullRequestsFilters.projectFilters,
					authorFilter: pullRequestsFilters.authorFilter,
					reviewerFilter: pullRequestsFilters.reviewerFilter,
					reviewFilter: pullRequestsFilters.reviewFilter,
					includeClosed: pullRequestsFilters.includeClosed,
					mergedOnly: pullRequestsFilters.mergedOnly,
				}),
			});
		},

		isPagesOpen: !!matchRoute({ to: "/pages", fuzzy: true }),
		openPages: () => navigate({ to: "/pages" }),

		isPluginsOpen: !!matchRoute({ to: "/plugins", fuzzy: true }),
		openPlugins: () => navigate({ to: "/plugins" }),
	};
}
