import type { Machine } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { isContactLost, placeKey } from "../../../../utils/runPlace";
import { PaneSummary } from "../../../components/PaneSummary";
import type { TrainingRunRow } from "../../../types";
import { isBusy, machineGpuName, type Processor } from "../../utils/processors";
import type { QueuedRun } from "../../utils/runQueue";
import { ComputePane } from "../ComputePane";
import { NewRunButton } from "../NewRunButton";
import { ProcessorRuns } from "../ProcessorRuns";
import { WaitingRuns } from "../WaitingRuns";
import { MachineConnection } from "./components/MachineConnection";
import { MachineGpus } from "./components/MachineGpus";

/** Another machine: whether it can take a run, what it has, and its runs. */
export function MachinePane({
	machine,
	processors,
	runs,
	queue,
	now,
	isChecking,
	isRemoving,
	error,
	onCheck,
	onRemove,
	back,
}: {
	machine: Machine;
	processors: Processor[];
	runs: TrainingRunRow[];
	queue: QueuedRun[];
	now: number;
	isChecking: boolean;
	isRemoving: boolean;
	error: string | null;
	onCheck: () => void;
	onRemove: () => void;
	back?: ReactNode;
}) {
	const { formatRelativeTime } = useFormat();
	const { name, lastCheck } = machine;
	const key = placeKey({ kind: "ssh", machineId: machine.id });
	const ownRuns = runs.filter((run) => placeKey(run.place) === key);
	const ownQueue = queue.filter(({ run }) => placeKey(run.place) === key);
	const active = ownRuns.find(isBusy);
	const activeName = active?.spec.name;
	const lost = ownRuns.find(isContactLost);
	const lostSince = lost?.contactLostAt
		? formatRelativeTime(lost.contactLostAt, now)
		: null;
	const lostName = lost?.spec.name;
	const gpuName = machineGpuName(machine);

	return (
		<ComputePane
			back={back}
			title={
				<>
					{name}{" "}
					{gpuName && (
						<span className="ml-1 font-normal text-muted-foreground">
							{gpuName}
						</span>
					)}
				</>
			}
			actions={
				<>
					<Button
						size="xs"
						variant="outline"
						disabled={isChecking}
						onClick={onCheck}
					>
						{isChecking ? <Trans>Checking…</Trans> : <Trans>Check again</Trans>}
					</Button>
					<NewRunButton />
				</>
			}
			aside={
				<>
					<MachineConnection machine={machine} now={now} />
					<Button
						size="xs"
						variant="outline"
						className="self-start"
						disabled={isRemoving}
						onClick={onRemove}
					>
						<Trans>Remove machine</Trans>
					</Button>
				</>
			}
		>
			{lost ? (
				<PaneSummary title={<Trans>Lost contact with {name}</Trans>}>
					<Trans>
						Lost contact {lostSince}. {lostName} may still be training.
					</Trans>
				</PaneSummary>
			) : !lastCheck ? (
				<PaneSummary title={<Trans>{name} is not checked yet</Trans>}>
					<Trans>Check it to see its GPUs, memory and disk.</Trans>
				</PaneSummary>
			) : !lastCheck.reachable ? (
				<PaneSummary title={<Trans>{name} did not answer</Trans>}>
					<span className="select-text">{lastCheck.problem}</span>
				</PaneSummary>
			) : lastCheck.problem ? (
				<PaneSummary title={<Trans>Runs cannot train on {name}</Trans>}>
					<span className="select-text">{lastCheck.problem}</span>
				</PaneSummary>
			) : active ? (
				<PaneSummary
					title={
						<Link
							to="/training/$runId"
							params={{ runId: active.id }}
							className="hover:underline"
						>
							<Trans>Training {activeName}</Trans>
						</Link>
					}
				/>
			) : (
				<PaneSummary title={<Trans>Ready for a run</Trans>}>
					{lastCheck.gpus.length === 0 && (
						<Trans>Anvil found no GPU. Runs there use the CPU.</Trans>
					)}
				</PaneSummary>
			)}
			{error && (
				<p role="alert" className="text-[13px] text-destructive">
					{error}
				</p>
			)}
			{!!lastCheck?.gpus.length && <MachineGpus gpus={lastCheck.gpus} />}
			<ProcessorRuns runs={ownRuns} now={now} />
			{ownQueue.length > 0 && (
				<WaitingRuns queue={ownQueue} processors={processors} />
			)}
		</ComputePane>
	);
}
