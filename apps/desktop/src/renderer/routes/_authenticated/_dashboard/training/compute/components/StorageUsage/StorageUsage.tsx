import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { alert } from "@superset/ui/atoms/Alert";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { LuTrash2 } from "react-icons/lu";
import { useFormatBytes } from "../../../../hooks/useFormatBytes";

const SHOWN = 5;

export interface TrainingStorage {
	runsBytes: number;
	modelsBytes: number;
	runs: { id: string; name: string; seed: number | null; bytes: number }[];
}

export function StorageUsage({
	storage,
	activeRunIds,
	isDeleting,
	onDelete,
}: {
	storage: TrainingStorage;
	activeRunIds: ReadonlySet<string>;
	isDeleting: boolean;
	onDelete: (runId: string) => void;
}) {
	const { t } = useLingui();
	const formatBytes = useFormatBytes();
	const { formatNumber } = useFormat();
	const [showsAll, setShowsAll] = useState(false);
	const runs = showsAll ? storage.runs : storage.runs.slice(0, SHOWN);
	const confirmDelete = (run: TrainingStorage["runs"][number]) =>
		alert({
			title: t`Delete this run?`,
			description: t`${run.name}, its metrics, logs and checkpoints will be removed from this machine. You cannot undo this.`,
			actions: [
				{ label: t`Cancel`, variant: "outline", onClick: () => {} },
				{
					label: t`Delete`,
					variant: "destructive",
					onClick: () => onDelete(run.id),
				},
			],
		});
	return (
		<section className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
			<h2 className="px-4 pt-3 pb-1 font-medium text-base">
				<Trans>Storage</Trans>
			</h2>
			<dl className="grid grid-cols-2 gap-4 px-4 pb-3 text-sm">
				<div>
					<dt className="text-muted-foreground text-xs">
						<Trans>Runs and checkpoints</Trans>
					</dt>
					<dd className="font-medium tabular-nums">
						{formatBytes(storage.runsBytes)}
					</dd>
				</div>
				<div>
					<dt className="text-muted-foreground text-xs">
						<Trans>Downloaded models</Trans>
					</dt>
					<dd className="flex flex-wrap items-baseline gap-x-2 font-medium tabular-nums">
						{formatBytes(storage.modelsBytes)}
						<Link
							to="/training/models"
							search={{ tab: "downloaded" }}
							className="font-normal text-muted-foreground text-xs hover:text-foreground hover:underline"
						>
							<Trans>Manage</Trans>
						</Link>
					</dd>
				</div>
			</dl>
			{runs.length > 0 && (
				<ul
					aria-label={t`Largest runs`}
					className="divide-y divide-border border-border border-t"
				>
					{runs.map((run) => (
						<li
							key={run.id}
							className="flex items-center gap-3 py-1.5 pr-2 pl-4 text-sm"
						>
							<Link
								to="/training/$runId"
								params={{ runId: run.id }}
								className="min-w-0 flex-1 truncate hover:underline"
							>
								{run.name}
								{run.seed !== null && (
									<span className="ml-2 text-muted-foreground text-xs tabular-nums">
										<Trans>Seed {formatNumber(run.seed)}</Trans>
									</span>
								)}
							</Link>
							<span className="shrink-0 text-muted-foreground tabular-nums">
								{formatBytes(run.bytes)}
							</span>
							<Button
								type="button"
								size="icon-sm"
								variant="ghost"
								aria-label={t`Delete ${run.name}`}
								disabled={isDeleting || activeRunIds.has(run.id)}
								onClick={() => confirmDelete(run)}
							>
								<LuTrash2 aria-hidden />
							</Button>
						</li>
					))}
				</ul>
			)}
			{storage.runs.length > SHOWN && !showsAll && (
				<div className="border-border border-t px-2 py-1.5">
					<Button
						type="button"
						size="sm"
						variant="ghost"
						onClick={() => setShowsAll(true)}
					>
						<Trans>Show all</Trans>
					</Button>
				</div>
			)}
		</section>
	);
}
