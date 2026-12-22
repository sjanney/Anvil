import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LuTrash2 } from "react-icons/lu";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { RUN_COLORS, TABLE_CELL, TABLE_HEAD } from "../../../../../constants";
import { ComputePane } from "../../../ComputePane";
import { ComputeVerdict } from "../../../ComputeVerdict";

export interface StorageViewProps {
	storage: {
		freeBytes: number | null;
		runsBytes: number;
		modelsBytes: number;
		runs: { id: string; name: string; seed: number | null; bytes: number }[];
	} | null;
	models: { id: string; sizeBytes: number | null }[];
	activeRunIds: ReadonlySet<string>;
	isDeleting: boolean;
	/** Shown when the storage is loading, or when something failed. */
	status?: ReactNode;
	back?: ReactNode;
	onDeleteRun: (id: string, name: string) => void;
	onDeleteModel: (id: string) => void;
}

/** What uses the disk, the largest first, each with a way to delete it. */
export function StorageView({
	storage,
	models,
	activeRunIds,
	isDeleting,
	status,
	back,
	onDeleteRun,
	onDeleteModel,
}: StorageViewProps) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const formatBytes = useFormatBytes();
	const usedBytes = (storage?.modelsBytes ?? 0) + (storage?.runsBytes ?? 0);
	const parts = storage && [
		{
			key: "models",
			label: <Trans>Downloaded models</Trans>,
			bytes: storage.modelsBytes,
			color: RUN_COLORS[0],
		},
		{
			key: "runs",
			label: <Trans>Runs and checkpoints</Trans>,
			bytes: storage.runsBytes,
			color: RUN_COLORS[1],
		},
	];
	const rows = storage
		? [
				...models.map(({ id, sizeBytes }) => ({
					kind: "model" as const,
					id,
					name: id,
					seed: null,
					bytes: sizeBytes ?? 0,
				})),
				...storage.runs.map((run) => ({ kind: "run" as const, ...run })),
			].sort((a, b) => b.bytes - a.bytes)
		: [];
	const used = formatBytes(usedBytes);

	return (
		<ComputePane back={back} title={<Trans>Storage</Trans>}>
			{storage && parts && (
				<>
					<ComputeVerdict
						title={
							storage.freeBytes === null ? (
								<Trans>Models and runs use {used}</Trans>
							) : (
								<Trans>
									Models and runs use {used}, and{" "}
									{formatBytes(storage.freeBytes)} is free
								</Trans>
							)
						}
					>
						{usedBytes > 0 && (
							<Trans>
								Downloaded models take{" "}
								{formatNumber(storage.modelsBytes / usedBytes, {
									style: "percent",
									maximumFractionDigits: 0,
								})}{" "}
								of it.
							</Trans>
						)}
					</ComputeVerdict>
					{usedBytes > 0 && (
						<figure className="space-y-2.5">
							<div
								aria-hidden
								className="flex h-3.5 gap-0.5 overflow-hidden rounded-sm"
							>
								{parts
									.filter(({ bytes }) => bytes > 0)
									.map(({ key, bytes, color }) => (
										<span
											key={key}
											className="min-w-1"
											style={{ flexGrow: bytes, backgroundColor: color }}
										/>
									))}
							</div>
							<figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
								{parts.map(({ key, label, bytes, color }) => (
									<span key={key} className="flex items-center gap-1.5">
										<span
											aria-hidden
											className="size-2 rounded-[2px]"
											style={{ backgroundColor: color }}
										/>
										<span className="text-muted-foreground">{label}</span>
										<span className="tabular-nums">{formatBytes(bytes)}</span>
									</span>
								))}
							</figcaption>
						</figure>
					)}
				</>
			)}
			{status}
			{rows.length > 0 && (
				<table className="w-full table-fixed text-[13px]">
					<thead>
						<tr>
							<th scope="col" className={cn(TABLE_HEAD, "text-left")}>
								<Trans>Name</Trans>
							</th>
							<th scope="col" className={cn(TABLE_HEAD, "w-24 pl-4 text-left")}>
								<Trans context="model or run">Kind</Trans>
							</th>
							<th
								scope="col"
								className={cn(TABLE_HEAD, "w-24 pl-4 text-right")}
							>
								<Trans>Size</Trans>
							</th>
							<th scope="col" className={cn(TABLE_HEAD, "w-10")}>
								<span className="sr-only">
									<Trans>Delete</Trans>
								</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{rows.map((row) => (
							<tr key={`${row.kind}-${row.id}`}>
								<th
									scope="row"
									className={cn(TABLE_CELL, "truncate text-left font-normal")}
								>
									{row.kind === "model" ? (
										<Link
											to="/training/models"
											search={{ tab: "downloaded", id: row.id }}
											title={row.name}
											className="hover:underline"
										>
											{row.name}
										</Link>
									) : (
										<Link
											to="/training/$runId"
											params={{ runId: row.id }}
											title={row.name}
											className="hover:underline"
										>
											{row.name}
										</Link>
									)}
									{row.seed !== null && (
										<span className="ml-1.5 text-muted-foreground tabular-nums">
											{t`seed ${formatNumber(row.seed)}`}
										</span>
									)}
								</th>
								<td className={cn(TABLE_CELL, "pl-4 text-muted-foreground")}>
									{row.kind === "model" ? (
										<Trans>Model</Trans>
									) : (
										<Trans context="a training run">Run</Trans>
									)}
								</td>
								<td className={cn(TABLE_CELL, "pl-4 text-right tabular-nums")}>
									{formatBytes(row.bytes)}
								</td>
								<td className={cn(TABLE_CELL, "text-right")}>
									<Button
										size="icon-xs"
										variant="ghost"
										className="text-muted-foreground"
										aria-label={t`Delete ${row.name}`}
										disabled={isDeleting || activeRunIds.has(row.id)}
										onClick={() =>
											row.kind === "model"
												? onDeleteModel(row.id)
												: onDeleteRun(row.id, row.name)
										}
									>
										<LuTrash2 aria-hidden className="size-3.5" />
									</Button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
		</ComputePane>
	);
}
