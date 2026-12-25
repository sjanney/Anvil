import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** Puts the saved code of a run on a new branch. */
export function useCreateBranch(id: string) {
	const { t } = useLingui();
	const { client } = useAnvilHost();
	return useMutation({
		mutationFn: async () => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.createBranch.mutate({ id });
		},
		onSuccess: ({ branch, leftOut }) =>
			toast.success(t`Created the branch ${branch}`, {
				description:
					leftOut.length > 0
						? t`${plural(leftOut.length, { one: "# new file is not code, so it stayed out.", other: "# new files are not code, so they stayed out." })}`
						: undefined,
			}),
		onError: (error) => toast.error(errorMessage(error)),
	});
}
