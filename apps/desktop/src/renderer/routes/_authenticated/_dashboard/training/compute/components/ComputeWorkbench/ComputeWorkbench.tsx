import type { ProviderId, SpendingLimits } from "@anvil/core";
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { useFormat } from "@superset/i18n/use-format";
import { alert } from "@superset/ui/atoms/Alert";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
	LuActivity,
	LuArrowLeft,
	LuChartColumn,
	LuCpu,
	LuGauge,
	LuHardDrive,
	LuPlus,
	LuServer,
	LuSlidersHorizontal,
} from "react-icons/lu";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { PageHeader } from "renderer/routes/_authenticated/_dashboard/components/PageHeader";
import { WindowChromeScope } from "renderer/routes/_authenticated/_dashboard/components/WindowChromeScope";
import { ResizablePanel } from "renderer/screens/main/components/ResizablePanel";
import { ProviderLogo } from "../../../../components/ProviderLogo";
import { useAnvilPlaces } from "../../../../hooks/useAnvilPlaces";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";
import { useLoadState } from "../../../../hooks/useLoadState";
import { useRunWaits } from "../../../../hooks/useRunWaits";
import { useTrainingCompute } from "../../../../hooks/useTrainingCompute";
import { PROVIDER_NAMES } from "../../../../utils/providerNames";
import { isContactLost, placeKey } from "../../../../utils/runPlace";
import {
	type CatalogEntry,
	CatalogList,
} from "../../../components/CatalogList";
import { StatusTag } from "../../../components/StatusTag";
import { TrainingSetup } from "../../../components/TrainingSetup";
import { useElementWidth } from "../../../hooks/useElementWidth";
import { useTrainingRuns } from "../../../hooks/useTrainingRuns";
import {
	RUN_LIST_WIDTH,
	useWorkbenchStore,
} from "../../../stores/workbenchStore";
import type { TrainingRunRow } from "../../../types";
import { paneWidths } from "../../../utils/paneWidths";
import { useMachineActions } from "../../hooks/useMachineActions";
import { useProcessorName } from "../../hooks/useProcessorName";
import { useProviderActions } from "../../hooks/useProviderActions";
import {
	isBusy,
	processors as listProcessors,
	machineGpuName,
	type Processor,
	processorsOfRun,
	remoteProcessors,
} from "../../utils/processors";
import { runQueue } from "../../utils/runQueue";
import { AddMachineDialog } from "../AddMachineDialog";
import { ComputePane } from "../ComputePane";
import { CostsPane } from "../CostsPane";
import { LimitsPane, type LimitsValue } from "../LimitsPane";
import { MachinePane } from "../MachinePane";
import { OverviewPane } from "../OverviewPane";
import { ProcessorPane } from "../ProcessorPane";
import { ProviderPane } from "../ProviderPane";
import type { Range } from "../RangeToggle";
import { StoragePane } from "../StoragePane";
import { MachineFacts } from "./components/MachineFacts";
import { PlacesNote } from "./components/PlacesNote";
import { UsageMeter } from "./components/UsageMeter";

const CLOCK_MS = 10_000;
const GIB = 1024 ** 3;
const ICON = "mx-auto size-3.5 text-muted-foreground";
const OVERVIEW = "overview";
const ADD_MACHINE = "add-machine";

/** The parts of this machine, with the page of the open one beside the list. */
export function ComputeWorkbench({ view }: { view: string | undefined }) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const cache = useQueryClient();
	const formatBytes = useFormatBytes();
	const { formatNumber, formatCurrency } = useFormat();
	const nameOf = useProcessorName();
	const { activeHostUrl, client, isOffline } = useAnvilHost();
	const { ref, width } = useElementWidth<HTMLDivElement>();
	const store = useWorkbenchStore();
	const now = useNow(CLOCK_MS).getTime();
	const [range, setRange] = useState<Range>(10);
	const { runs, projects } = useTrainingRuns();
	const compute = useTrainingCompute({ live: true });
	const waits = useRunWaits(runs.some(({ status }) => status === "queued"));
	const providerActions = useProviderActions();
	const save = useMutation({
		mutationFn: async ({
			value: { interpreter, ...limits },
			spending,
		}: {
			value: LimitsValue;
			spending?: SpendingLimits;
		}) => {
			if (!client) throw new Error(t`The host service is not running`);
			if (interpreter !== compute.data?.interpreter)
				await client.anvilRuns.setTrainingPython.mutate({ interpreter });
			await client.anvilRuns.setLimits.mutate(limits);
			if (spending) await providerActions.setSpendingLimits(spending);
		},
		onSettled: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
	});

	const places = useAnvilPlaces({ live: true });
	const machineActions = useMachineActions();
	const [isAdding, setAdding] = useState(false);
	const { data } = compute;
	const { loadError: error } = useLoadState(
		compute,
		activeHostUrl ?? "",
		isOffline,
	);
	const processors = data
		? [
				...listProcessors(data),
				...remoteProcessors(places.machines, places.providers, runs),
			]
		: [];
	const queue = runQueue(runs, waits);
	const { list: listWidth, isNarrow } = paneWidths({
		available: width,
		list: store.listWidth,
		agent: store.agentWidth,
		isAgentOpen: false,
	});
	const isRemote = places.support === "ready";
	const openId =
		[
			OVERVIEW,
			"storage",
			"limits",
			...(isRemote ? ["costs"] : []),
			...places.providers.map(({ provider }) =>
				placeKey({ kind: "provider", provider }),
			),
			...processors.map(({ id }) => id),
		].find((id) => id === view) ?? (isNarrow ? null : OVERVIEW);
	const showsList = !isNarrow || openId === null;
	const openProcessor = processors.find(({ id }) => id === openId);

	const show = (id: string | undefined, replace: boolean) =>
		void navigate({
			to: "/training/compute",
			search: { view: id },
			replace,
		});
	const open = (id: string) =>
		id === ADD_MACHINE ? setAdding(true) : show(id, !isNarrow);
	const openProvider = places.providers.find(
		({ provider }) => placeKey({ kind: "provider", provider }) === openId,
	);
	const confirmDisconnect = (provider: ProviderId) => {
		const name = PROVIDER_NAMES[provider];
		alert({
			title: t`Disconnect ${name}?`,
			description: t`Anvil removes the API key from the system keychain.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Disconnect`,
					variant: "destructive",
					onClick: () => providerActions.disconnect.mutate(provider),
				},
			],
		});
	};
	const openMachine = places.machines.find(
		({ id }) => placeKey({ kind: "ssh", machineId: id }) === openId,
	);
	const confirmRemove = ({ id, name }: { id: string; name: string }) =>
		alert({
			title: t`Remove this machine?`,
			description: t`Anvil forgets ${name}. Files on that machine stay there.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Remove`,
					variant: "destructive",
					onClick: () => machineActions.remove.mutate(id),
				},
			],
		});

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
	const noAnswer = (
		<StatusTag tone="warning">
			<Trans>No answer</Trans>
		</StatusTag>
	);
	const runsAt = (key: string) =>
		runs.filter((run) => placeKey(run.place) === key);
	const machineEntries: CatalogEntry[] = places.machines.map((machine) => {
		const key = placeKey({ kind: "ssh", machineId: machine.id });
		const here = runsAt(key);
		const waiting = queue.filter(({ run }) => placeKey(run.place) === key);
		const isDown =
			machine.lastCheck?.reachable === false || here.some(isContactLost);
		return {
			id: key,
			name: machine.name,
			icon: <LuServer aria-hidden className={ICON} />,
			note: machineGpuName(machine),
			detail: isDown ? (
				noAnswer
			) : here.some(isBusy) ? (
				<Trans>Training</Trans>
			) : (
				waitingLabel(waiting.length)
			),
		};
	});
	const providerEntries: CatalogEntry[] = places.providers.map(
		({ provider, supported, connected, problem }) => {
			const key = placeKey({ kind: "provider", provider });
			const training = runsAt(key).filter(isBusy).length;
			return {
				id: key,
				name: PROVIDER_NAMES[provider],
				icon: <ProviderLogo provider={provider} className="mx-auto" />,
				detail: !supported ? (
					<Trans>Not available yet</Trans>
				) : !connected ? (
					<Trans context="a cloud provider of GPUs">Connect</Trans>
				) : runsAt(key).some(isContactLost) ? (
					noAnswer
				) : problem ? (
					<Trans>Problem</Trans>
				) : training > 0 ? (
					t`${plural(training, { one: "# training", other: "# training" })}`
				) : null,
			};
		},
	);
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
						...(isRemote
							? [
									{
										id: "costs",
										name: t`Costs`,
										icon: <LuChartColumn aria-hidden className={ICON} />,
										detail: places.costs
											? formatCurrency(places.costs.spentUsd)
											: null,
									},
								]
							: []),
					],
				},
				{
					key: "processors",
					title: <Trans>Processors</Trans>,
					entries: processors
						.filter(({ place }) => place.kind === "local")
						.map(processorEntry),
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
				...(isRemote
					? [
							{
								key: "machines",
								title: <Trans>Other machines</Trans>,
								entries: [
									...machineEntries,
									{
										id: ADD_MACHINE,
										name: t`Add machine`,
										icon: <LuPlus aria-hidden className={ICON} />,
										isAction: true,
									},
								],
							},
							{
								key: "providers",
								title: <Trans>Providers</Trans>,
								entries: providerEntries,
							},
						]
					: []),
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
					{data && <PlacesNote places={places} />}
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
								setup={<TrainingSetup showsReady />}
								value={{
									interpreter: data.interpreter,
									maxRunMinutes: data.limits.maxRunMinutes,
									stallMinutes: data.limits.stallMinutes,
									minFreeDiskGiB: data.limits.minFreeDiskGiB,
									keepLastCheckpoints: data.limits.keepLastCheckpoints,
									keepAwake: data.limits.keepAwake,
								}}
								spending={places.costs?.limits}
								isSaving={save.isPending}
								error={save.error ? errorMessage(save.error) : null}
								onSave={(value, spending) => save.mutate({ value, spending })}
							/>
						) : openId === "costs" ? (
							<CostsPane
								back={back}
								costs={places.costs}
								error={places.error}
								projectNames={
									new Map(projects.map(({ id, name }) => [id, name]))
								}
								now={now}
								onChangeLimits={() => open("limits")}
							/>
						) : openProvider ? (
							<ProviderPane
								key={openProvider.provider}
								back={back}
								status={openProvider}
								gpus={places.gpus[openProvider.provider]}
								gpuError={places.gpuErrors[openProvider.provider]}
								costs={places.costs}
								runs={runs}
								now={now}
								isDisconnecting={providerActions.disconnect.isPending}
								error={
									providerActions.disconnect.variables ===
										openProvider.provider && providerActions.disconnect.error
										? errorMessage(providerActions.disconnect.error)
										: null
								}
								onConnect={(apiKey) =>
									providerActions.connect(openProvider.provider, apiKey)
								}
								onDisconnect={() => confirmDisconnect(openProvider.provider)}
								onSeeCosts={() => open("costs")}
								onChangeLimits={() => open("limits")}
							/>
						) : openMachine ? (
							<MachinePane
								key={openMachine.id}
								{...shared}
								machine={openMachine}
								isChecking={machineActions.refresh.isPending}
								isRemoving={machineActions.remove.isPending}
								error={
									machineActions.refresh.variables === openMachine.id &&
									machineActions.refresh.error
										? errorMessage(machineActions.refresh.error)
										: machineActions.remove.variables === openMachine.id &&
												machineActions.remove.error
											? errorMessage(machineActions.remove.error)
											: null
								}
								onCheck={() => machineActions.refresh.mutate(openMachine.id)}
								onRemove={() => confirmRemove(openMachine)}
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
			{isAdding && (
				<AddMachineDialog
					open
					onOpenChange={setAdding}
					onCheck={machineActions.check}
					onAdd={machineActions.add}
				/>
			)}
		</div>
	);
}
