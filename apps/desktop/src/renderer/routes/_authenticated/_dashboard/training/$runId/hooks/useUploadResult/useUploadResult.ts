import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

const POLL_MS = 1500;

/** Plans an upload while its dialog is open, and follows the one that runs. */
export function useUploadResult(id: string) {
	const { t } = useLingui();
	const { activeHostUrl, client } = useAnvilHost();
	const [isOpen, setIsOpen] = useState(false);
	const requireClient = () => {
		if (!client) throw new Error(t`The host service is not running`);
		return client.anvilRuns;
	};
	const plan = useQuery({
		queryKey: ["anvil-upload-plan", activeHostUrl, id],
		queryFn: () => requireClient().uploadPlan.query({ id }),
		enabled: isOpen,
		gcTime: 0,
		retry: false,
	});
	const state = useQuery({
		queryKey: ["anvil-upload-state", activeHostUrl, id],
		queryFn: () => requireClient().uploadState.query({ id }),
		enabled: isOpen,
		gcTime: 0,
		refetchInterval: ({ state: { data } }) =>
			data?.status === "uploading" ? POLL_MS : false,
	});
	const start = useMutation({
		mutationFn: (target: {
			account: string;
			name: string;
			checkpoint?: string;
		}) => requireClient().uploadResult.mutate({ id, ...target }),
		onSuccess: () => state.refetch(),
	});
	const cancel = useMutation({
		mutationFn: () => requireClient().cancelUpload.mutate({ id }),
		onSuccess: () => state.refetch(),
	});
	const problem = start.error ?? plan.error ?? state.error;
	return {
		open: () => {
			start.reset();
			setIsOpen(true);
		},
		dialog: isOpen && {
			plan: plan.data,
			state: state.data ?? null,
			error: problem ? errorMessage(problem) : null,
			isStarting: start.isPending,
			onUpload: start.mutate,
			onCancelUpload: () => cancel.mutate(),
			onRefresh: () => void plan.refetch(),
			onClose: () => setIsOpen(false),
		},
	};
}
