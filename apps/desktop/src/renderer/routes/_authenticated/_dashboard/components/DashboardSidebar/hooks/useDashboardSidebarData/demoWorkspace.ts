import {
	DEMO_WORKSPACE_ID,
	DEMO_WORKSPACE_NAME,
} from "renderer/lib/anvil-demo/fixtures";
import type { DashboardSidebarWorkspace } from "../../types";

export function demoWorkspace(now: number): DashboardSidebarWorkspace {
	return {
		id: DEMO_WORKSPACE_ID,
		projectId: null,
		hostId: "demo",
		hostType: "local-device",
		type: "session",
		hostIsOnline: true,
		accentColor: null,
		name: DEMO_WORKSPACE_NAME,
		branch: "",
		pullRequest: null,
		repoUrl: null,
		branchExistsOnRemote: false,
		previewUrl: null,
		needsRebase: null,
		behindCount: null,
		createdAt: new Date(now - 30 * 60_000),
		updatedAt: new Date(now),
		lastActivityAt: now,
		taskId: null,
		isPinned: false,
		pendingTransaction: null,
		isMine: true,
		creator: null,
		sandboxStatus: null,
	};
}
