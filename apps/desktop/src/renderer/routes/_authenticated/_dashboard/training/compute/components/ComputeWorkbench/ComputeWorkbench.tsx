import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
	LuActivity,
	LuArrowLeft,
	LuCpu,
	LuGauge,
	LuHardDrive,
	LuSlidersHorizontal,
} from "react-icons/lu";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { WindowChromeScope } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";
import { ResizablePanel } from "renderer/screens/main/components/ResizablePanel";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import { useRunWaits } from "../../../../hooks/useRunWaits";
import { useTrainingCompute } from "../../../../hooks/useTrainingCompute";
import {
	type CatalogEntry,
	CatalogList,
} from "../../../components/CatalogList";
import { useElementWidth } from "../../../hooks/useElementWidth";
import { useTrainingRuns } from "../../../hooks/useTrainingRuns";
import {
	RUN_LIST_WIDTH,
	useWorkbenchStore,
} from "../../../stores/workbenchStore";
import type { TrainingRunRow } from "../../../types";
import { paneWidths } from "../../../utils/paneWidths";
import { useProcessorName } from "../../hooks/useProcessorName";
import {
	isBusy,
	processors as listProcessors,
	type Processor,
	processorsOfRun,
} from "../../utils/processors";
import { runQueue } from "../../utils/runQueue";
import { ComputePane } from "../ComputePane";
import { LimitsPane, type LimitsValue } from "../LimitsPane";
import { OverviewPane } from "../OverviewPane";
import { ProcessorPane } from "../ProcessorPane";
import type { Range } from "../RangeToggle";
import { StoragePane } from "../StoragePane";
import { MachineFacts } from "./components/MachineFacts";
import { UsageMeter } from "./components/UsageMeter";

const CLOCK_MS = 10_000;
const GIB = 1024 ** 3;
const ICON = "mx-auto size-3.5 text-muted-foreground";
const OVERVIEW = "overview";

/** The parts of this machine, with the page of the open one beside the list. */
export function ComputeWorkbench({ view }: { view: string | undefined }) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const cache = useQueryClient();
	const formatBytes = useFormatBytes();
	const { formatNumber } = useFormat();
	const nameOf = useProcessorName();
	const { activeHostUrl, client } = useAnvilHost();
	const { ref, width } = useElementWidth<HTMLDivElement>();
	const store = useWorkbenchStore();
	const now = useNow(CLOCK_MS).getTime();
	const [range, setRange] = useState<Range>(10);
	const { runs } = useTrainingRuns();
	const compute = useTrainingCompute({ live: true });
	const waits = useRunWaits(runs.some(({ status }) => status === "queued"));
	const save = useMutation({
		mutationFn: async ({ interpreter, ...limits }: LimitsValue) => {
			if (!client) throw new Error(t`The host service is not running`);
			if (interpreter !== compute.data?.interpreter)
				await client.anvilRuns.setTrainingPython.mutate({ interpreter });
			await client.anvilRuns.setLimits.mutate(limits);
		},
		onSettled: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
	});

	const { data, error } = compute;
	const processors = data ? listProcessors(data) : [];
	const queue = runQueue(runs, waits);
	const { list: listWidth, isNarrow } = paneWidths({
		available: width,
		list: store.listWidth,
		agent: store.agentWidth,
		isAgentOpen: false,
	});
	const openId =
		[OVERVIEW, "storage", "limits", ...processors.map(({ id }) => id)].find(
			(id) => id === view,
		) ?? (isNarrow ? null : OVERVIEW);
	const showsList = !isNarrow || openId === null;
	const openProcessor = processors.find(({ id }) => id === openId);

	const show = (id: string | undefined, replace: boolean) =>
		void navigate({
			to: "/training/compute",
			search: { view: id },
			replace,
		});
	const open = (id: string) => show(id, !isNarrow);

	const waitingLabel = (count: number) =>
		count > 0
			? t`${plural(count, { one: "# waiting", other: "# waiting" })}`
			: null;
	const processorEntry = (processor: Processor): CatalogEntry => {
		const { id, kind, name, utilization } = processor;
		const Icon = kind === "cpu" ? LuCpu : LuGauge;
		const isHere = (run: TrainingRunRow) =>
			processorsOfRun(run, processors).includes(id);
		const waiting = queue.filter(({ run }) => isHere(run)).length;
		return {
			id,
			name: nameOf(processor),
			icon: <Icon aria-hidden className={ICON} />,
			note: kind === "gpu" ? name?.replace(/^NVIDIA (GeForce )?/, "") : null,
			detail:
				utilization !== null ? (
					<UsageMeter
						share={utilization / 100}
						label={formatNumber(utilization / 100, {
							style: "percent",
							maximumFractionDigits: 0,
						})}
					/>
				) : waiting > 0 ? (
					waitingLabel(waiting)
				) : runs.some((run) => isBusy(run) && isHere(run)) ? (
					<Trans>Training</Trans>
				) : null,
		};
	};
	const sections = data
		? [
				{
					key: "overview",
					entries: [
						{
							id: OVERVIEW,
							name: t`Overview`,
							icon: <LuActivity aria-hidden className={ICON} />,
							detail: waitingLabel(queue.length),
						},
					],
				},
				{
					key: "processors",
					title: <Trans>Processors</Trans>,
					entries: processors.map(processorEntry),
				},
				{
					key: "machine",
					title: <Trans>This machine</Trans>,
					entries: [
						{
							id: "storage",
							name: t`Storage`,
							icon: <LuHardDrive aria-hidden className={ICON} />,
							detail:
								data.freeDiskBytes === null
									? null
									: t`${formatBytes(data.freeDiskBytes)} free`,
						},
						{
							id: "limits",
							name: t`Limits`,
							icon: <LuSlidersHorizontal aria-hidden className={ICON} />,
						},
					],
				},
			]
		: [];
	const back = showsList ? undefined : (
		<Button
			variant="ghost"
			size="xs"
			className="-ml-2 shrink-0 text-muted-foreground"
			onClick={() => show(undefined, true)}
		>
			<LuArrowLeft aria-hidden />
			<Trans>Compute</Trans>
		</Button>
	);
	const shared = { back, processors, runs, queue, now, range };

	return (
		<div ref={ref} className="flex h-full min-h-0 w-full min-w-0 flex-1">
			{showsList && (
				<ResizablePanel
					disabled={isNarrow}
					width={listWidth}
					onWidthChange={store.setListWidth}
					minWidth={RUN_LIST_WIDTH.min}
					maxWidth={RUN_LIST_WIDTH.max}
					handleSide="right"
					onDoubleClickHandle={() => store.setListWidth(RUN_LIST_WIDTH.initial)}
					className="flex min-h-0 flex-col bg-background"
				>
					<PageHeader
						reservesWindowControls={isNarrow}
						className="border-border border-b"
						contentClassName="text-[13px]"
						start={
							<h1 className="truncate font-medium">
								<Trans>Compute</Trans>
							</h1>
						}
					/>
					<CatalogList
						sections={sections}
						openId={openId}
						isLoading={!data && !error}
						error={data ? undefined : error}
						empty={<Trans>The host service is not running</Trans>}
						onOpen={({ id }) => open(id)}
						onRetry={() => void compute.refetch()}
					/>
					{data && <MachineFacts compute={data} />}
				</ResizablePanel>
			)}
			{(!isNarrow || openId !== null) && (
				<WindowChromeScope enabled={!showsList}>
					<div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background">
						{!data ? (
							<ComputePane back={back} title={<Trans>Overview</Trans>}>
								{error ? (
									<p role="alert" className="text-[13px] text-muted-foreground">
										{errorMessage(error)}
									</p>
								) : (
									<>
										<Skeleton className="h-5 w-72" />
										<Skeleton className="h-40 w-full" />
									</>
								)}
							</ComputePane>
						) : openId === "storage" ? (
							<StoragePane
								back={back}
								activeRunIds={
									new Set(
										runs
											.filter(({ finishedAt }) => finishedAt === null)
											.map(({ id }) => id),
									)
								}
							/>
						) : openId === "limits" ? (
							<LimitsPane
								back={back}
								value={{
									interpreter: data.interpreter,
									maxRunMinutes: data.limits.maxRunMinutes,
									stallMinutes: data.limits.stallMinutes,
									minFreeDiskGiB: data.limits.minFreeDiskGiB,
								}}
								isSaving={save.isPending}
								error={save.error ? errorMessage(save.error) : null}
								onSave={save.mutate}
							/>
						) : openProcessor ? (
							<ProcessorPane
								key={openProcessor.id}
								{...shared}
								processor={openProcessor}
								onRangeChange={setRange}
							/>
						) : (
							<OverviewPane
								{...shared}
								freeDiskBytes={data.freeDiskBytes}
								minFreeDiskBytes={data.limits.minFreeDiskGiB * GIB}
								onRangeChange={setRange}
								onOpen={open}
							/>
						)}
					</div>
				</WindowChromeScope>
			)}
		</div>
	);
}
