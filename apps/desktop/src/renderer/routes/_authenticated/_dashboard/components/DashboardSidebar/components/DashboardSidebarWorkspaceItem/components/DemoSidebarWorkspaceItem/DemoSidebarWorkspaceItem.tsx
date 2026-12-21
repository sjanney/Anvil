import { useNavigate } from "@tanstack/react-router";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import type { DashboardSidebarWorkspace } from "../../../../types";
import { DashboardSidebarCollapsedWorkspaceButton } from "../DashboardSidebarCollapsedWorkspaceButton";
import { DashboardSidebarExpandedWorkspaceRow } from "../DashboardSidebarExpandedWorkspaceRow";

export function DemoSidebarWorkspaceItem({
	workspace,
	isCollapsed,
}: {
	workspace: DashboardSidebarWorkspace;
	isCollapsed?: boolean;
}) {
	const navigate = useNavigate();
	const matchRoute = useMatchRoute();
	const target = {
		to: "/workspace/$workspaceId",
		params: { workspaceId: workspace.id },
	} as const;
	const active = !!matchRoute(target);
	const open = () => void navigate(target);

	return isCollapsed ? (
		<DashboardSidebarCollapsedWorkspaceButton
			aria-label={workspace.name}
			hostType={workspace.hostType}
			hostIsOnline={workspace.hostIsOnline}
			workspaceType={workspace.type}
			isActive={active}
			isCreatePending={false}
			onClick={open}
		/>
	) : (
		<DashboardSidebarExpandedWorkspaceRow
			workspace={workspace}
			isActive={active}
			isRenaming={false}
			renameValue=""
			indentation="top-level"
			onClick={open}
			onKeyboardActivate={open}
			onRenameValueChange={() => {}}
			onSubmitRename={() => {}}
			onCancelRename={() => {}}
			onRemoveFromSidebarClick={() => {}}
		/>
	);
}
