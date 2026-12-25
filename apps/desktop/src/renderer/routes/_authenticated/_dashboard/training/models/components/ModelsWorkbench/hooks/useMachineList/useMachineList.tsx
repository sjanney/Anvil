import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { LuBox } from "react-icons/lu";
import { ModelIcon } from "../../../../../../components/ModelIcon";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { useTrainingCompute } from "../../../../../../hooks/useTrainingCompute";
import { useCheckpoints } from "../../../../../hooks/useCheckpoints";
import type { useModelDownloads } from "../../../../../hooks/useModelDownloads";
import { shortName } from "../../../../../utils/hubModel";
import { DownloadMark } from "../../../DownloadMark";
import { ListSearch } from "../../../ListSearch";
import { ROW_ICON } from "../../constants";
import type { TabList } from "../../types";
import { checkpointsByRun } from "../../utils/checkpointsByRun";

const sum = (sizes: readonly (number | null)[]) =>
	sizes.reduce<number>((total, size) => total + (size ?? 0), 0);

/** Downloaded models and the checkpoints of your runs, the largest models first. */
export function useMachineList({
	downloads,
	isLoading,
}: Pick<
	ReturnType<typeof useModelDownloads>,
	"downloads" | "isLoading"
>): TabList {
	const { t } = useLingui();
	const formatBytes = useFormatBytes();
	const { data: compute } = useTrainingCompute();
	const checkpoints = useCheckpoints();
	const [text, setText] = useState("");
	const matches = (name: string) =>
		name.toLowerCase().includes(text.trim().toLowerCase());

	const models = downloads.filter(
		({ status }) =>
			status === "downloaded" ||
			status === "downloading" ||
			status === "queued",
	);
	const saved = checkpoints.data ?? [];
	const used = formatBytes(
		sum([...models, ...saved].map(({ sizeBytes }) => sizeBytes)),
	);
	const free = compute?.freeDiskBytes ?? null;
	return {
		sections: [
			{
				key: "models",
				title: <Trans>Downloaded models</Trans>,
				entries: models
					.filter(({ id }) => matches(id))
					.toSorted((a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0))
					.map(({ id, sizeBytes, status }) => ({
						id,
						name: shortName(id),
						icon: <ModelIcon id={id} className={ROW_ICON} />,
						detail: sizeBytes === null ? null : formatBytes(sizeBytes),
						mark: <DownloadMark status={status} />,
					})),
			},
			{
				key: "checkpoints",
				title: <Trans>Your checkpoints</Trans>,
				entries: checkpointsByRun(saved)
					.filter(({ runName }) => matches(runName))
					.map(({ runId, runName, count, sizeBytes }) => ({
						id: runId,
						runId,
						name: runName,
						icon: (
							<LuBox
								aria-hidden
								className="mx-auto size-3.5 text-muted-foreground"
							/>
						),
						subtitle: t`${plural(count, { one: "# checkpoint", other: "# checkpoints" })}`,
						detail: formatBytes(sizeBytes),
					})),
			},
		],
		isLoading: isLoading || checkpoints.isPending,
		error: checkpoints.error,
		onRetry: () => void checkpoints.refetch(),
		controls: (
			<ListSearch
				value={text}
				onChange={setText}
				label={t`Search this machine`}
			/>
		),
		footer: (
			<span className="flex justify-between gap-3 tabular-nums">
				<Trans>{used} used</Trans>
				{free !== null && (
					<span>
						<Trans>{formatBytes(free)} free</Trans>
					</span>
				)}
			</span>
		),
	};
}
