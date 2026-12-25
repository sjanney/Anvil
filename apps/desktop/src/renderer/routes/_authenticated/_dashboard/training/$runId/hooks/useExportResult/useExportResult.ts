import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

/** Lists the files of an export while its dialog is open, then writes them. */
export function useExportResult(
	id: string,
	onExported: (folder: string) => void,
) {
	const { t } = useLingui();
	const { activeHostUrl, client } = useAnvilHost();
	const [isOpen, setIsOpen] = useState(false);
	const files = useQuery({
		queryKey: ["anvil-result-files", activeHostUrl, id],
		queryFn: () => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.resultFiles.query({ id });
		},
		enabled: isOpen,
		gcTime: 0,
		retry: false,
	});
	const write = useMutation({
		mutationFn: async () => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.exportResult.mutate({ id });
		},
		onSuccess: ({ path }) => {
			setIsOpen(false);
			onExported(path);
		},
	});
	const problem = write.error ?? files.error;
	return {
		open: () => {
			write.reset();
			setIsOpen(true);
		},
		dialog: isOpen && {
			result: files.data,
			error: problem ? errorMessage(problem) : null,
			isExporting: write.isPending,
			onExport: () => write.mutate(),
			onClose: () => setIsOpen(false),
		},
	};
}
