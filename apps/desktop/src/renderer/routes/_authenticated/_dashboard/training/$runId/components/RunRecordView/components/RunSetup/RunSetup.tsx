import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LuCopy, LuDices } from "react-icons/lu";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { RunCommand } from "renderer/routes/_authenticated/_dashboard/components/RunCommand";
import { useGpuLabel } from "renderer/routes/_authenticated/_dashboard/hooks/useGpuLabel";
import type { RunCost } from "../../../../../../utils/runCost";
import { PaneSection } from "../../../../../components/PaneSection";
import type { RunRecord } from "../../../../../types";
import { describeMachine } from "../../../../../utils/describeMachine";

const HASH_LENGTH = 8;
/** The packages that change a result most often. */
const KEY_PACKAGES = ["torch", "transformers", "peft", "trl", "mlx-lm"];

/** Everything that made the run, and the two ways to repeat it. */
export function RunSetup({
	run,
	projectName,
	placeName,
	cost,
	isRelaunching,
	onRepeatExactly,
	onNewSeed,
}: {
	run: RunRecord;
	projectName: string | null;
	placeName: string | null;
	cost: RunCost | null;
	isRelaunching: boolean;
	/** Set when the run ended. */
	onRepeatExactly?: () => void;
	onNewSeed?: () => void;
}) {
	const gpuLabel = useGpuLabel();
	const { formatCurrency, formatDateTime, formatNumber } = useFormat();
	const amount = formatCurrency(cost?.usd ?? 0);
	const { provenance, configuration, spec } = run;
	const packages = provenance?.environment?.packages ?? {};
	const mono = "min-w-0 select-text break-all font-mono text-xs";
	const rows: { key: string; label: ReactNode; value: ReactNode }[] = [
		{ key: "model", label: <Trans>Model</Trans>, value: configuration?.model },
		{
			key: "dataset",
			label: <Trans>Dataset</Trans>,
			value: configuration?.dataset,
		},
		{
			key: "testSet",
			label: <Trans>Test set</Trans>,
			value: configuration?.testSet,
		},
		{
			key: "command",
			label: <Trans>Command</Trans>,
			value: <RunCommand command={spec.command} args={spec.args} />,
		},
		{
			key: "seed",
			label: <Trans>Seed</Trans>,
			value: spec.seed === undefined ? null : formatNumber(spec.seed),
		},
		{
			key: "compute",
			label: <Trans>Compute</Trans>,
			value: placeName ?? gpuLabel(run),
		},
		{
			key: "machine",
			label: <Trans>Computer</Trans>,
			value: describeMachine(provenance?.machine),
		},
		{
			key: "startedBy",
			label: <Trans>Started by</Trans>,
			value:
				run.startedBy === "agent" ? (
					<Trans context="who started a run">An agent</Trans>
				) : run.startedBy === "user" ? (
					<Trans context="who started a run">You</Trans>
				) : null,
		},
		{
			key: "cost",
			label: <Trans>Cost</Trans>,
			value:
				cost &&
				(cost.isEstimate ? (
					<Trans>About {amount}, until the bill confirms it</Trans>
				) : (
					amount
				)),
		},
		{
			key: "code",
			label: <Trans>Code</Trans>,
			value: provenance?.commit && (
				<>
					<span className={mono} title={provenance.commit}>
						{provenance.commit.slice(0, HASH_LENGTH)}
					</span>
					{provenance.dirty && (
						<span className="text-muted-foreground">
							{" "}
							<Trans>with uncommitted changes</Trans>
						</span>
					)}
				</>
			),
		},
		{
			key: "packages",
			label: <Trans>Packages</Trans>,
			value: KEY_PACKAGES.filter((name) => packages[name])
				.map((name) => `${name} ${packages[name]}`)
				.join(", "),
		},
		{
			key: "data",
			label: <Trans>Data version</Trans>,
			value: provenance?.data
				?.filter(({ hash }) => hash)
				.map(({ path, hash }) => (
					<span key={path} className={mono} title={hash ?? undefined}>
						{path} {hash?.slice(0, HASH_LENGTH)}{" "}
					</span>
				)),
		},
		{ key: "project", label: <Trans>Project</Trans>, value: projectName },
		{
			key: "experiment",
			label: <Trans>Experiment</Trans>,
			value: run.experimentId && (
				<Link
					className="text-link hover:underline"
					to="/training/experiments/$experimentId"
					params={{ experimentId: run.experimentId }}
				>
					<Trans>Open experiment</Trans>
				</Link>
			),
		},
		{
			key: "workspace",
			label: <Trans>Workspace</Trans>,
			value: provenance?.workspaceId && (
				<Link
					className="text-link hover:underline"
					to="/workspace/$workspaceId"
					params={{ workspaceId: provenance.workspaceId }}
				>
					<Trans>Open workspace</Trans>
				</Link>
			),
		},
		{
			key: "queued",
			label: <Trans>Queued</Trans>,
			value: formatDateTime(run.createdAt, {
				dateStyle: "medium",
				timeStyle: "short",
			}),
		},
	];
	const details: typeof rows = [
		{ key: "exit", label: <Trans>Exit code</Trans>, value: run.exitCode },
		{
			key: "id",
			label: <Trans>Run ID</Trans>,
			value: <span className={mono}>{run.id}</span>,
		},
		{
			key: "folder",
			label: <Trans>Output folder</Trans>,
			value: <span className={mono}>{run.artifacts.path}</span>,
		},
	];
	const list = (entries: typeof rows) => (
		<dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 text-[13px]">
			{entries
				.filter(
					({ value }) =>
						value !== null &&
						value !== undefined &&
						value !== "" &&
						!(Array.isArray(value) && value.length === 0),
				)
				.map(({ key, label, value }) => (
					<div key={key} className="contents">
						<dt className="py-1 text-muted-foreground">{label}</dt>
						<dd className="min-w-0 break-words py-1 tabular-nums">{value}</dd>
					</div>
				))}
		</dl>
	);
	return (
		<PaneSection
			title={<Trans>Setup</Trans>}
			actions={
				(onRepeatExactly || onNewSeed) && (
					<>
						{" "}
						{onRepeatExactly && (
							<Button
								variant="outline"
								size="xs"
								disabled={isRelaunching}
								onClick={onRepeatExactly}
							>
								<LuCopy aria-hidden />
								<Trans>Repeat exactly</Trans>
							</Button>
						)}
						{onNewSeed && (
							<Button
								variant="outline"
								size="xs"
								disabled={isRelaunching}
								onClick={onNewSeed}
							>
								<LuDices aria-hidden />
								<Trans>New seed</Trans>
							</Button>
						)}
					</>
				)
			}
		>
			{list(rows)}
			<AnvilDisclosure
				label={<Trans>Details</Trans>}
				className="mt-1"
				triggerClassName="py-1 text-[13px] text-muted-foreground"
			>
				{list(details)}
			</AnvilDisclosure>
		</PaneSection>
	);
}
