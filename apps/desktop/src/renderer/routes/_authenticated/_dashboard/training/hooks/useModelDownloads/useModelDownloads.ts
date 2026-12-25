import { useLingui } from "@lingui/react/macro";
import { alert } from "@superset/ui/atoms/Alert";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useFormatBytes } from "../../../hooks/useFormatBytes";
import { useTrainingCompute } from "../../../hooks/useTrainingCompute";

const LARGE_BYTES = 2e9;
const POLL_MS = 1000;

export function useModelDownloads({ enabled = true } = {}) {
	const { t } = useLingui();
	const formatBytes = useFormatBytes();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const { data: compute } = useTrainingCompute({ enabled });
	const queryKey = ["anvil-model-downloads", activeHostUrl];
	const requireClient = () => {
		if (!client) throw new Error(t`The host service is not running`);
		return client.anvilRuns;
	};
	const list = useQuery({
		queryKey,
		queryFn: () => client?.anvilRuns.modelDownloads.query() ?? [],
		enabled: !!client && enabled,
		refetchInterval: (entry) =>
			entry.state.data?.some(({ status }) => status === "downloading")
				? POLL_MS
				: false,
		retry: false,
	});

	function confirmLarge(id: string, bytes: number) {
		const size = formatBytes(bytes);
		const free = compute?.freeDiskBytes ?? null;
		return new Promise<boolean>((resolve) => {
			alert({
				title: t`Download ${size}?`,
				description:
					free === null
						? t`${id} is a large model.`
						: bytes > free
							? t`${id} does not fit. Only ${formatBytes(free)} is free on this disk.`
							: t`${id} is a large model. ${formatBytes(free)} is free on this disk.`,
				onDismiss: () => resolve(false),
				actions: [
					{
						label: t`Cancel`,
						variant: "outline",
						onClick: () => resolve(false),
					},
					...(free !== null && bytes > free
						? []
						: [{ label: t`Download`, onClick: () => resolve(true) }]),
				],
			});
		});
	}

	const download = useMutation({
		mutationFn: async (id: string) => {
			const { bytes } = await requireClient()
				.modelSize.query({ id })
				.catch(() => ({ bytes: 0 }));
			if (bytes > LARGE_BYTES && !(await confirmLarge(id, bytes))) return null;
			return requireClient().downloadModel.mutate({ id });
		},
		onSuccess: (data) => {
			if (data) cache.setQueryData(queryKey, data);
		},
	});
	const cancel = useMutation({
		mutationFn: (id: string) =>
			requireClient().cancelModelDownload.mutate({ id }),
		onSuccess: (data) => cache.setQueryData(queryKey, data),
	});
	const remove = useMutation({
		mutationFn: (id: string) => requireClient().removeModel.mutate({ id }),
		onSuccess: (data) => {
			cache.setQueryData(queryKey, data);
			void cache.invalidateQueries({
				queryKey: ["anvil-training", activeHostUrl],
			});
		},
	});

	function confirmRemove(id: string, onSuccess?: () => void) {
		const size = list.data?.find((entry) => entry.id === id)?.sizeBytes ?? null;
		alert({
			title: t`Delete this model?`,
			description:
				size === null
					? t`${id} will be removed from the Hugging Face cache on this machine. Other tools that use it must download it again.`
					: t`${id} will be removed from the Hugging Face cache on this machine, which frees ${formatBytes(size)}. Other tools that use it must download it again.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Delete`,
					variant: "destructive",
					onClick: () => remove.mutate(id, { onSuccess }),
				},
			],
		});
	}

	return {
		downloads: list.data ?? [],
		isLoading: !client || list.isPending,
		active: list.data?.find(({ status }) => status === "downloading"),
		problem: download.error ?? cancel.error ?? remove.error,
		download,
		cancel,
		remove,
		confirmRemove,
	};
}
