import { createFileRoute } from "@tanstack/react-router";
import { Redirect } from "renderer/components/Redirect";
import { DEMO_WORKSPACE_ID } from "renderer/lib/anvil-demo/fixtures";
import { useAnvilDemoStore } from "renderer/lib/anvil-demo/store";
import { isTrueSearchParam } from "renderer/routes/_authenticated/_dashboard/utils/isTrueSearchParam";
import { NewWorkspaceScreen } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/components/NewWorkspaceScreen";
import { DashboardNewWorkspaceDraftProvider } from "renderer/routes/_authenticated/components/DashboardNewWorkspaceModal/DashboardNewWorkspaceDraftContext";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/new-workspace/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): { projectId?: string; session?: boolean; host?: string } => ({
		projectId:
			typeof search.projectId === "string" ? search.projectId : undefined,
		session: isTrueSearchParam(search.session) ? true : undefined,
		host: typeof search.host === "string" ? search.host : undefined,
	}),
	component: NewWorkspacePage,
});

/**
 * The create surface. It is a real route, not a dialog — every "new
 * workspace" entry point navigates here via `useOpenNewWorkspace`.
 */
function NewWorkspacePage() {
	const { projectId, session, host } = Route.useSearch();
	const isDemo = useAnvilDemoStore((state) => state.demo !== null);
	if (isDemo)
		return (
			<Redirect
				to="/workspace/$workspaceId"
				params={{ workspaceId: DEMO_WORKSPACE_ID }}
				replace
			/>
		);
	return (
		<DashboardNewWorkspaceDraftProvider onClose={() => {}}>
			<NewWorkspaceScreen
				isOpen
				preSelectedProjectId={projectId ?? null}
				preSelectedSession={session === true}
				preSelectedHostId={host ?? null}
			/>
		</DashboardNewWorkspaceDraftProvider>
	);
}
