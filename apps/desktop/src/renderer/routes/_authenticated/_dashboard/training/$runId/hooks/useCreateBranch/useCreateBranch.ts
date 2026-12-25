import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { useWorkspaceCreates } from "renderer/stores/workspace-creates";

/** Long enough to read, and then to click. */
const TOAST_MS = 15_000;

/** Puts the saved code of a run on a new branch, and offers a workspace with it. */
export function useCreateBranch(id: string, projectId: string | undefined) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { client, isDemo } = useAnvilHost();
	const { machineId } = useLocalHostService();
	const { submit } = useWorkspaceCreates();
	const openWorkspace = (branch: string) => {
		if (!projectId || !machineId) return;
		const workspaceId = crypto.randomUUID();
		// The page of the workspace shows the progress, and an error.
		submit({
			hostId: machineId,
			snapshot: { id: workspaceId, projectId, branch },
		});
		void navigate({
			to: "/workspace/$workspaceId",
			params: { workspaceId },
		});
	};
	return useMutation({
		mutationFn: async () => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.createBranch.mutate({ id });
		},
		onSuccess: ({ branch, leftOut }) =>
			toast.success(t`Created the branch ${branch}`, {
				duration: TOAST_MS,
				description:
					leftOut.length > 0
						? t`${plural(leftOut.length, { one: "# new file is not code, so it stayed out.", other: "# new files are not code, so they stayed out." })}`
						: undefined,
				action:
					projectId && machineId && !isDemo
						? {
								label: t`Open workspace`,
								onClick: () => openWorkspace(branch),
							}
						: undefined,
			}),
		onError: (error) => toast.error(errorMessage(error)),
	});
}
