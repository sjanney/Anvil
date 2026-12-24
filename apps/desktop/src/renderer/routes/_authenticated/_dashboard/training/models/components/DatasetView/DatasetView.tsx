import type { DatasetFormat } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import type { ReactNode } from "react";
import { LuArrowUpRight, LuLayers, LuSparkles } from "react-icons/lu";
import { DatasetRows } from "../../../components/DatasetRows";
import { RunListRow } from "../../../components/RunListRow";
import { TrainingPaneHeader } from "../../../components/TrainingPaneHeader";
import type { TrainingRunRow } from "../../../types";
import { distinctNames } from "../../../utils/distinctNames";
import { isHubDataset } from "../../utils/runDatasets";
import { DatasetVerdict } from "./components/DatasetVerdict";

export interface DatasetViewProps {
	id: string;
	preview: {
		columns: string[];
		rows: string[][];
		/** Null when the built-in fine-tuning cannot read the rows. */
		format: DatasetFormat | null;
		totalRows: number | null;
	} | null;
	isLoading: boolean;
	error?: unknown;
	/** The runs that used this dataset. */
	runs: readonly TrainingRunRow[];
	now: number;
	/** Set when the list is hidden, to go back to it. */
	back?: ReactNode;
	onUse: () => void;
	onPrepare: () => void;
	/** Asks an agent to train on data that is ready. */
	onAskAgent: () => void;
	onOpenRun: (runId: string) => void;
}

export function DatasetView({
	id,
	preview,
	isLoading,
	error,
	runs,
	now,
	back,
	onUse,
	onPrepare,
	onAskAgent,
	onOpenRun,
}: DatasetViewProps) {
	const { t } = useLingui();
	const isOnHub = isHubDataset(id);
	const separator = isOnHub ? id.indexOf("/") : -1;
	const names = distinctNames(runs.map(({ spec }) => spec.name));
	const needsWork = preview?.format === null;
	return (
		<div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
			<TrainingPaneHeader
				back={back}
				parent={separator > 0 ? id.slice(0, separator) : undefined}
				title={id.slice(separator + 1)}
				actions={
					<>
						{isOnHub && (
							<Button
								asChild
								variant="ghost"
								size="icon-xs"
								className="text-muted-foreground"
							>
								<a
									href={new URL(
										`/datasets/${id}`,
										"https://huggingface.co",
									).toString()}
									target="_blank"
									rel="noreferrer"
									aria-label={t`Open on Hugging Face`}
								>
									<LuArrowUpRight aria-hidden className="size-3.5" />
								</a>
							</Button>
						)}
						{needsWork ? (
							<Button size="xs" onClick={onPrepare}>
								<LuSparkles aria-hidden />
								<Trans>Prepare with an agent</Trans>
							</Button>
						) : (
							<Button size="xs" variant="outline" onClick={onAskAgent}>
								<LuSparkles aria-hidden />
								<Trans>Ask an agent</Trans>
							</Button>
						)}
						<Button
							size="xs"
							variant={needsWork ? "outline" : "default"}
							onClick={onUse}
						>
							<LuLayers aria-hidden />
							<Trans>Use for a new run</Trans>
						</Button>
					</>
				}
			/>
			<div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-10">
				<div className="flex max-w-4xl flex-col gap-6">
					{!isOnHub ? (
						<p className="max-w-prose text-[13px] text-muted-foreground">
							<Trans>
								This data is not on Hugging Face, so Anvil cannot show its rows
								here. Open a run to see the project that has it.
							</Trans>
						</p>
					) : isLoading ? (
						<div className="space-y-3" aria-busy>
							<Skeleton className="h-5 w-72" />
							<Skeleton className="h-4 w-96 max-w-full" />
							<Skeleton className="h-40 w-full" />
						</div>
					) : error ? (
						<p role="alert" className="text-[13px] text-muted-foreground">
							{errorMessage(error)}
						</p>
					) : (
						preview && (
							<>
								<DatasetVerdict
									format={preview.format}
									totalRows={preview.totalRows}
								/>
								<section className="min-w-0">
									<h3 className="mb-1 text-muted-foreground text-xs">
										<Trans>First rows</Trans>
									</h3>
									<div className="-mx-2">
										<DatasetRows
											columns={preview.columns}
											rows={preview.rows}
										/>
									</div>
								</section>
							</>
						)
					)}
					{runs.length > 0 && (
						<section>
							<h3 className="mb-1 text-muted-foreground text-xs">
								<Trans>Runs that used it</Trans>
							</h3>
							<ul className="@container -mx-3.5">
								{runs.map((run, index) => (
									<RunListRow
										key={run.id}
										run={run}
										name={names[index] ?? run.spec.name}
										now={now}
										isOpen={false}
										onOpen={() => onOpenRun(run.id)}
									/>
								))}
							</ul>
						</section>
					)}
				</div>
			</div>
		</div>
	);
}
