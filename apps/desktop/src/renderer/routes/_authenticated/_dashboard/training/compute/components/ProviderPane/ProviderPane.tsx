import type { Costs, ProviderGpu, ProviderStatus } from "@anvil/core";
import { Plural, Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { ProviderLogo } from "../../../../components/ProviderLogo";
import { PROVIDER_NAMES } from "../../../../utils/providerNames";
import { runCost } from "../../../../utils/runCost";
import { isContactLost, placeKey } from "../../../../utils/runPlace";
import { PaneSection } from "../../../components/PaneSection";
import { PaneSummary } from "../../../components/PaneSummary";
import type { TrainingRunRow } from "../../../types";
import { isBusy } from "../../utils/processors";
import { ComputePane } from "../ComputePane";
import { NewRunButton } from "../NewRunButton";
import { ProcessorRuns } from "../ProcessorRuns";
import { ConnectProvider } from "./components/ConnectProvider";
import { MonthSpending } from "./components/MonthSpending";
import { ProviderGpus } from "./components/ProviderGpus";

/** A cloud that rents GPUs: its connection, prices and runs. */
export function ProviderPane({
	status: { provider, supported, connected, problem },
	gpus,
	gpuError,
	costs,
	runs,
	now,
	isDisconnecting,
	error,
	onConnect,
	onDisconnect,
	onSeeCosts,
	onChangeLimits,
	back,
}: {
	status: ProviderStatus;
	gpus: ProviderGpu[] | undefined;
	gpuError: unknown;
	costs: Costs | undefined;
	runs: TrainingRunRow[];
	now: number;
	isDisconnecting: boolean;
	error: string | null;
	onConnect: (apiKey: string) => Promise<unknown>;
	onDisconnect: () => void;
	onSeeCosts: () => void;
	onChangeLimits: () => void;
	back?: ReactNode;
}) {
	const name = PROVIDER_NAMES[provider];
	const key = placeKey({ kind: "provider", provider });
	const ownRuns = runs.filter((run) => placeKey(run.place) === key);
	const training = ownRuns.filter(isBusy).length;
	const lost = ownRuns.filter(isContactLost).length;
	const isReady = supported && connected;

	return (
		<ComputePane
			back={back}
			title={
				<span className="flex items-center gap-2">
					<ProviderLogo provider={provider} />
					{name}
				</span>
			}
			actions={isReady && <NewRunButton />}
			aside={
				isReady && (
					<>
						{costs && (
							<MonthSpending
								costs={costs}
								onSeeCosts={onSeeCosts}
								onChangeLimits={onChangeLimits}
							/>
						)}
						<PaneSection title={<Trans>Connection</Trans>}>
							<p className="pb-2">
								<Trans>The API key is in the system keychain.</Trans>
							</p>
							<Button
								size="xs"
								variant="outline"
								disabled={isDisconnecting}
								onClick={onDisconnect}
							>
								<Trans>Disconnect</Trans>
							</Button>
						</PaneSection>
					</>
				)
			}
		>
			{!supported ? (
				<PaneSummary title={<Trans>{name} is not available yet</Trans>}>
					<Trans>
						This version of Anvil cannot train there. A machine that you can
						reach with SSH works under Other machines.
					</Trans>
				</PaneSummary>
			) : !connected ? (
				<PaneSummary title={<Trans>Connect {name}</Trans>}>
					{problem ?? (
						<Trans>Rent a GPU for one run, and pay {name} for its time.</Trans>
					)}
				</PaneSummary>
			) : (
				<PaneSummary
					title={
						training > 0 ? (
							<Plural
								value={training}
								one={`# run is training on ${name}`}
								other={`# runs are training on ${name}`}
							/>
						) : (
							<Trans>Ready for a run</Trans>
						)
					}
				>
					{problem}
					{lost > 0 && (
						<Plural
							value={lost}
							one="Anvil lost contact with # run. It may still be training."
							other="Anvil lost contact with # runs. They may still be training."
						/>
					)}
				</PaneSummary>
			)}
			{error && (
				<p role="alert" className="text-[13px] text-destructive">
					{error}
				</p>
			)}
			{supported && !connected && (
				<ConnectProvider provider={provider} onConnect={onConnect} />
			)}
			{isReady && <ProviderGpus gpus={gpus} error={gpuError} />}
			{(isReady || ownRuns.length > 0) && (
				<ProcessorRuns
					runs={ownRuns}
					now={now}
					costOf={(run) => runCost(run, costs?.charges ?? [], now)}
				/>
			)}
		</ComputePane>
	);
}
