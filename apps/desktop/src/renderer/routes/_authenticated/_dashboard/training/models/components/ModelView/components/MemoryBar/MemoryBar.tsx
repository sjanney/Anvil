import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import { PaneSection } from "../../../../../components/PaneSection";
import type { TrainingMemory } from "../../../../../utils/trainingMemory";
import type { modelFit } from "../../../../utils/modelFit";

const WEIGHTS = "bg-[var(--anvil-ink-blue)]";
const ROOM = "bg-[var(--anvil-ink-blue)]/35";
const RESERVED = "bg-muted-foreground/20";

/** How the weights share the memory of one device. The same scale for each model. */
export function MemoryBar({
	weightBytes,
	fit,
	memory,
	peakBytes,
}: {
	weightBytes: number;
	fit: ReturnType<typeof modelFit>;
	memory: TrainingMemory;
	/** The most that a finished run with this model used. */
	peakBytes: number | null;
}) {
	const formatBytes = useFormatBytes();
	const scale = Math.max(memory.totalBytes, weightBytes);
	const at = (bytes: number) => `${Math.min(100, (bytes / scale) * 100)}%`;
	const isOver = fit.weights === "too-large";
	const freeBytes = Math.max(0, memory.totalBytes - weightBytes);
	const parts: {
		key: string;
		label: ReactNode;
		bytes: number;
		color: string;
	}[] = [
		{
			key: "weights",
			label: <Trans>Weights</Trans>,
			bytes: weightBytes,
			color: isOver ? "bg-destructive" : WEIGHTS,
		},
		{
			key: "room",
			label: <Trans>Room to train</Trans>,
			bytes: fit.roomBytes,
			color: ROOM,
		},
		{
			key: "reserved",
			label:
				fit.weights === "tight" ? (
					<Trans context="memory that the model does not use">Left free</Trans>
				) : (
					<Trans>Kept for the system</Trans>
				),
			bytes: Math.min(fit.reservedBytes, freeBytes),
			color: RESERVED,
		},
	].filter(({ bytes }) => bytes > 0);
	const markers = [
		...(isOver ? [{ key: "device", bytes: memory.totalBytes }] : []),
		...(peakBytes === null ? [] : [{ key: "peak", bytes: peakBytes }]),
	];

	return (
		<PaneSection framed title={<Trans>Memory</Trans>}>
			<figure className="space-y-2.5 py-1">
				<div aria-hidden className="relative">
					<div className="flex h-3.5 gap-px overflow-hidden rounded-sm">
						{parts.map(({ key, bytes, color }) => (
							<span
								key={key}
								style={{ width: at(bytes) }}
								className={cn("h-full", color)}
							/>
						))}
					</div>
					{markers.map(({ key, bytes }) => (
						<span
							key={key}
							style={{ left: at(bytes) }}
							className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-foreground ring-1 ring-background"
						/>
					))}
				</div>
				<figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
					{parts.map(({ key, label, bytes, color }) => (
						<span key={key} className="flex items-center gap-1.5">
							<span aria-hidden className={cn("size-2 rounded-[2px]", color)} />
							<span className="text-muted-foreground">{label}</span>
							<span className="tabular-nums">{formatBytes(bytes)}</span>
						</span>
					))}
					{markers.map(({ key, bytes }) => (
						<span key={key} className="flex items-center gap-1.5">
							<span aria-hidden className="h-3 w-0.5 bg-foreground" />
							<span className="text-muted-foreground">
								{key === "peak" ? (
									<Trans>Peak in your runs</Trans>
								) : memory.kind === "gpu" ? (
									<Trans>One GPU has</Trans>
								) : (
									<Trans>This machine has</Trans>
								)}
							</span>
							<span className="tabular-nums">{formatBytes(bytes)}</span>
						</span>
					))}
				</figcaption>
			</figure>
		</PaneSection>
	);
}
