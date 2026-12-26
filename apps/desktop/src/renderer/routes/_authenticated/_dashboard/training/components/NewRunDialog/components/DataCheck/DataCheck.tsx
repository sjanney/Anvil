import { isDatasetFile } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { isNotFound } from "renderer/routes/_authenticated/_dashboard/hooks/useLoadState/isNotFound";
import { DataCheckReport } from "../DataCheckReport";

/** Checks a dataset file before a run trains on it. Shows nothing for an older host. */
export function DataCheck({
	projectId,
	dataset,
	maxLength,
}: {
	projectId: string;
	dataset: string;
	/** The tokens at which the run cuts a row. */
	maxLength: number;
}) {
	const { activeHostUrl, client } = useAnvilHost();
	const isFile = isDatasetFile(dataset);
	const check = useQuery({
		queryKey: [
			"anvil-training",
			activeHostUrl,
			"dataset-check",
			projectId,
			dataset,
			maxLength,
		],
		queryFn: () =>
			client?.anvilRuns.datasetCheck.query({ projectId, dataset, maxLength }) ??
			Promise.resolve(null),
		enabled: !!client && isFile,
		// The file can change between two looks.
		staleTime: 0,
		gcTime: 0,
		retry: false,
	});
	if (!isFile || !client || isNotFound(check.error)) return null;
	if (check.data?.state === "checked")
		return <DataCheckReport check={check.data} />;
	return (
		<p className="text-muted-foreground text-xs">
			{check.isPending ? (
				<Trans>Checking the data…</Trans>
			) : check.error ? (
				errorMessage(check.error)
			) : check.data ? (
				<Trans>
					Anvil can check the data when Python has the training packages.
				</Trans>
			) : null}
		</p>
	);
}
