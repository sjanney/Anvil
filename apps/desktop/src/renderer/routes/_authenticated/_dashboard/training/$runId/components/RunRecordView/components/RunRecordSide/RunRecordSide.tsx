import { Trans } from "@lingui/react/macro";
import { formatElapsed } from "@superset/i18n/format";
import { useFormat } from "@superset/i18n/use-format";
import { Link } from "@tanstack/react-router";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { AnvilRunStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/AnvilRunStatusBadge";
import { PropertyRow } from "renderer/routes/_authenticated/_dashboard/components/PropertyRow";
import { useGpuLabel } from "renderer/routes/_authenticated/_dashboard/hooks/useGpuLabel";
import type { RunRecord } from "../../../../../types";

interface RunRecordSideProps {
	run: RunRecord;
	projectName: string | null;
	now: number;
}

export function RunRecordSide({ run, projectName, now }: RunRecordSideProps) {
	const gpuLabel = useGpuLabel();
	const { formatDateTime, formatNumber } = useFormat();
	const empty = <span className="text-muted-foreground">—</span>;
	return (
		<aside className="space-y-1 px-3 py-[18px] text-[13px]">
			<PropertyRow label={<Trans>Status</Trans>}>
				<AnvilRunStatusBadge status={run.status} />
			</PropertyRow>
			<PropertyRow label={<Trans>Project</Trans>}>
				{projectName ?? empty}
			</PropertyRow>
			{run.configuration?.model && (
				<PropertyRow label={<Trans>Model</Trans>}>
					<span className="break-all">{run.configuration.model}</span>
				</PropertyRow>
			)}
			{run.configuration?.dataset && (
				<PropertyRow label={<Trans>Dataset</Trans>}>
					<span className="break-all">{run.configuration.dataset}</span>
				</PropertyRow>
			)}
			{run.provenance?.workspaceId && (
				<PropertyRow label={<Trans>Workspace</Trans>}>
					<Link
						className="text-link hover:underline"
						to="/workspace/$workspaceId"
						params={{ workspaceId: run.provenance.workspaceId }}
					>
						<Trans>Open workspace</Trans>
					</Link>
				</PropertyRow>
			)}
			{run.experimentId && (
				<PropertyRow label={<Trans>Experiment</Trans>}>
					<Link
						className="text-link hover:underline"
						to="/training/experiments/$experimentId"
						params={{ experimentId: run.experimentId }}
					>
						<Trans>Open experiment</Trans>
					</Link>
				</PropertyRow>
			)}
			{run.spec.seed !== undefined && (
				<PropertyRow label={<Trans>Seed</Trans>}>
					<span className="tabular-nums">{formatNumber(run.spec.seed)}</span>
				</PropertyRow>
			)}
			<PropertyRow label={<Trans>Compute</Trans>}>{gpuLabel(run)}</PropertyRow>
			<PropertyRow label={<Trans>Queued</Trans>}>
				<span className="tabular-nums">
					{formatDateTime(run.createdAt, {
						dateStyle: "medium",
						timeStyle: "short",
					})}
				</span>
			</PropertyRow>
			<PropertyRow label={<Trans>Duration</Trans>}>
				{run.startedAt ? (
					<span className="tabular-nums">
						{formatElapsed(run.startedAt, run.finishedAt ?? now)}
					</span>
				) : (
					empty
				)}
			</PropertyRow>
			<AnvilDisclosure
				label={<Trans>Details</Trans>}
				className="mt-3 border-border border-t pt-2"
				triggerClassName="px-1.5 py-1.5 font-medium"
			>
				{run.provenance?.commit && (
					<PropertyRow label={<Trans>Commit</Trans>}>
						<span className="font-mono text-xs" title={run.provenance.commit}>
							{run.provenance.commit.slice(0, 8)}
						</span>
					</PropertyRow>
				)}
				<PropertyRow label={<Trans>Exit code</Trans>}>
					{run.exitCode !== null ? (
						<span className="font-mono tabular-nums">{run.exitCode}</span>
					) : (
						empty
					)}
				</PropertyRow>
				<PropertyRow label={<Trans>Run ID</Trans>}>
					<span
						className="min-w-0 cursor-text select-text truncate font-mono text-xs"
						title={run.id}
					>
						{run.id}
					</span>
				</PropertyRow>
				<PropertyRow label={<Trans>Output folder</Trans>}>
					<span
						className="min-w-0 cursor-text select-text truncate font-mono text-xs"
						title={run.artifacts.path}
					>
						{run.artifacts.path}
					</span>
				</PropertyRow>
			</AnvilDisclosure>
		</aside>
	);
}
