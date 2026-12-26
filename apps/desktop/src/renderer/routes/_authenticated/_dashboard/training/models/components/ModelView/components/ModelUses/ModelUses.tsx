import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { LuCircleAlert, LuCircleCheck, LuCircleX } from "react-icons/lu";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { PANE_SURFACE, TABLE_CELL, TABLE_HEAD } from "../../../../../constants";
import type { TrainingMemory } from "../../../../../utils/trainingMemory";
import type { MemoryFit, modelFit } from "../../../../utils/modelFit";

function FitMark({ fit }: { fit: MemoryFit }) {
	const Icon =
		fit === "fits"
			? LuCircleCheck
			: fit === "tight"
				? LuCircleAlert
				: LuCircleX;
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5",
				fit === "too-large" && "text-destructive",
			)}
		>
			<Icon
				aria-hidden
				className={cn(
					"size-3.5 shrink-0",
					fit !== "too-large" && "text-muted-foreground",
				)}
			/>
			{fit === "fits" ? (
				<Trans context="the model fits in memory">Yes</Trans>
			) : fit === "tight" ? (
				<Trans context="the model barely fits in memory">Tight</Trans>
			) : (
				<Trans context="the model does not fit in memory">Too large</Trans>
			)}
		</span>
	);
}

/** What the memory of this machine allows: running it, an adapter, or all of its weights. */
export function ModelUses({
	weightBytes,
	fit,
	memory,
}: {
	weightBytes: number;
	fit: ReturnType<typeof modelFit>;
	memory: TrainingMemory;
}) {
	const formatBytes = useFormatBytes();
	const weights = formatBytes(weightBytes);
	const rows: {
		key: string;
		label: ReactNode;
		bytes: ReactNode;
		fit: MemoryFit;
	}[] = [
		{
			key: "run",
			label: <Trans>Run it</Trans>,
			bytes: weights,
			fit: fit.weights,
		},
		{
			key: "adapter",
			label: <Trans>Fine-tune an adapter (LoRA)</Trans>,
			bytes: <Trans>{weights} plus your batch</Trans>,
			fit: fit.weights,
		},
		{
			key: "full",
			label: <Trans>Train every weight</Trans>,
			bytes: <Trans>about {formatBytes(fit.fullTrainingBytes)}</Trans>,
			fit: fit.fullTraining,
		},
	];
	return (
		<div className={cn(PANE_SURFACE, "px-3 py-1")}>
			<table className="w-full table-fixed text-left text-[13px]">
				<thead>
					<tr>
						<th scope="col" className={cn(TABLE_HEAD, "w-2/5")}>
							<Trans>What you can do with it</Trans>
						</th>
						<th scope="col" className={TABLE_HEAD}>
							<Trans>Memory</Trans>
						</th>
						<th scope="col" className={cn(TABLE_HEAD, "truncate")}>
							{memory.kind === "gpu" && memory.name ? (
								<Trans context="on one GPU of this model">
									On one {memory.name}
								</Trans>
							) : (
								<Trans>On this machine</Trans>
							)}
						</th>
					</tr>
				</thead>
				<tbody>
					{rows.map(({ key, label, bytes, fit: rowFit }) => (
						<tr key={key}>
							<th scope="row" className={cn(TABLE_CELL, "font-normal")}>
								{label}
							</th>
							<td className={cn(TABLE_CELL, "tabular-nums")}>{bytes}</td>
							<td className={TABLE_CELL}>
								<FitMark fit={rowFit} />
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
