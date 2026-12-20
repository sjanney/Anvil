import type { RunStatus } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";

export interface RunDetailsProps {
	name: string;
	status: RunStatus;
	logTail: string;
	logTruncated: boolean;
	artifacts: {
		path: string;
		metrics: Record<string, number> | null;
		checkpoints: string[];
	};
	assignedGpuIds?: number[] | null;
	resumedFromId?: string | null;
	onSelectRun?: (id: string) => void;
	onResume?: (checkpoint: string) => void;
	resuming?: boolean;
	onCancel: () => void;
}

export function RunDetails({
	name,
	status,
	logTail,
	logTruncated,
	artifacts,
	assignedGpuIds,
	resumedFromId,
	onSelectRun,
	onResume,
	resuming,
	onCancel,
}: RunDetailsProps) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const finished =
		status !== "queued" && status !== "running" && status !== "canceling";
	const statusLabels: Record<RunStatus, string> = {
		queued: t`Queued`,
		running: t`Running`,
		canceling: t`Canceling`,
		succeeded: t`Completed`,
		failed: t`Failed`,
		canceled: t`Canceled`,
		interrupted: t`Stopped`,
	};
	return (
		<section className="min-w-0 rounded-lg border p-4">
			<div className="mb-4 flex items-start justify-between gap-3">
				<div className="min-w-0">
					<h2 className="break-words text-base font-medium">{name}</h2>
					<p className="text-sm text-muted-foreground">
						{statusLabels[status]}
					</p>
				</div>
				{(status === "queued" || status === "running") && (
					<Button variant="outline" size="sm" onClick={onCancel}>
						<Trans>Cancel</Trans>
					</Button>
				)}
			</div>
			{assignedGpuIds && assignedGpuIds.length > 0 && (
				<p className="mb-3 text-sm text-muted-foreground">
					<Trans>Devices</Trans>{" "}
					{assignedGpuIds
						.map((index) => `GPU ${formatNumber(index)}`)
						.join(", ")}
				</p>
			)}
			{resumedFromId && (
				<Button
					className="mb-3"
					variant="outline"
					size="sm"
					onClick={() => onSelectRun?.(resumedFromId)}
				>
					<Trans>Source run</Trans>
				</Button>
			)}
			<h3 className="mb-2 text-sm font-medium">
				<Trans>Logs</Trans>
			</h3>
			{logTruncated && (
				<p className="mb-2 text-sm text-muted-foreground">
					<Trans>Earlier log output was truncated.</Trans>
				</p>
			)}
			<pre className="min-h-24 max-h-[50vh] overflow-auto rounded bg-muted p-3 text-xs">
				{logTail}
			</pre>
			{artifacts.metrics && Object.keys(artifacts.metrics).length > 0 && (
				<>
					<h3 className="mb-2 mt-4 text-sm font-medium">
						<Trans>Metrics</Trans>
					</h3>
					<dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm">
						{Object.entries(artifacts.metrics).map(([key, value]) => (
							<div key={key} className="contents">
								<dt className="break-words">{key}</dt>
								<dd>{formatNumber(value, { maximumSignificantDigits: 6 })}</dd>
							</div>
						))}
					</dl>
				</>
			)}
			{artifacts.checkpoints.length > 0 && (
				<>
					<h3 className="mb-2 mt-4 text-sm font-medium">
						<Trans>Checkpoints</Trans>
					</h3>
					<ul className="text-sm">
						{artifacts.checkpoints.map((name) => (
							<li
								key={name}
								className="flex items-center justify-between gap-2 py-1"
							>
								<span className="min-w-0 break-all">{name}</span>
								{finished && onResume && (
									<Button
										variant="outline"
										size="sm"
										disabled={resuming}
										onClick={() => onResume(name)}
									>
										<Trans>Resume</Trans>
									</Button>
								)}
							</li>
						))}
					</ul>
				</>
			)}
			<p className="mt-4 break-all text-xs text-muted-foreground">
				{artifacts.path}
			</p>
		</section>
	);
}
