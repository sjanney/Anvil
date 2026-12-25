import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { useFormatBytes } from "../../../../../../hooks/useFormatBytes";
import type { HubDownloadStatus } from "../../../../../components/HubBrowser";
import type { TrainingMemory } from "../../../../../utils/trainingMemory";
import type { modelFit } from "../../../../utils/modelFit";

export interface DownloadProgress {
	savedBytes: number;
	totalBytes: number;
}

/** Whether this machine can train the model, then what is missing before it can be used. */
export function ModelVerdict({
	weightBytes,
	fit,
	memory,
	isTextModel,
	isGated,
	status,
	progress,
	freeDiskBytes,
}: {
	weightBytes: number | null;
	fit: ReturnType<typeof modelFit> | null;
	memory: TrainingMemory | null;
	isTextModel: boolean;
	isGated: boolean;
	status?: HubDownloadStatus;
	/** Null until the size of the download is known. */
	progress?: DownloadProgress | null;
	freeDiskBytes: number | null;
}) {
	const formatBytes = useFormatBytes();
	const isGpu = memory?.kind === "gpu";
	const weights = weightBytes === null ? null : formatBytes(weightBytes);

	let title: ReactNode;
	let reason: ReactNode = null;
	if (weights === null) {
		title = <Trans>The size of this model is not known</Trans>;
		reason = <Trans>Hugging Face lists no size for its weights.</Trans>;
	} else if (!fit || !memory) {
		title = <Trans>Needs {weights} to load</Trans>;
	} else if (fit.weights === "too-large") {
		title = isGpu ? (
			<Trans>Too large for one of your GPUs</Trans>
		) : (
			<Trans>Too large for this machine</Trans>
		);
		reason = (
			<Trans>
				The weights need {weights}, and the most that one run gets here is{" "}
				{formatBytes(memory.totalBytes)}.
			</Trans>
		);
	} else if (fit.weights === "tight") {
		title = <Trans>Loads, but leaves too little room to train</Trans>;
		reason = (
			<Trans>
				The weights need {weights} of {formatBytes(memory.totalBytes)}. Anvil
				keeps {formatBytes(fit.reservedBytes)} free for the system.
			</Trans>
		);
	} else {
		const room = formatBytes(fit.roomBytes);
		title = isGpu ? (
			<Trans>Fits on one GPU with {room} of room to train</Trans>
		) : (
			<Trans>Fits on this machine with {room} of room to train</Trans>
		);
	}
	if (weights !== null && !isTextModel)
		reason = (
			<>
				{reason}{" "}
				<Trans>
					The built-in fine-tuning trains text models. An agent can write a
					script for this one.
				</Trans>
			</>
		);

	return (
		<section className="min-w-0 space-y-0.5">
			<h2 className="font-semibold text-[15px] leading-snug">{title}</h2>
			<p className="max-w-[80ch] text-[13px] text-muted-foreground">
				{reason}{" "}
				{status === "downloading" && progress ? (
					<Trans>
						The weights are downloading to this machine:{" "}
						{formatBytes(progress.savedBytes)} of{" "}
						{formatBytes(progress.totalBytes)}.
					</Trans>
				) : status === "downloading" ? (
					<Trans>The weights are downloading to this machine.</Trans>
				) : status === "queued" ? (
					<Trans>It waits for another download.</Trans>
				) : status === "downloaded" ? (
					<Trans>It is on this machine and ready to use.</Trans>
				) : status === "unavailable" ? (
					<Trans>Model downloads require Python 3 and huggingface_hub.</Trans>
				) : status === "access-required" ? (
					<Trans>
						Sign in with Hugging Face and request access to this model.
					</Trans>
				) : status === "offline" ? (
					<span role="alert" className="text-destructive">
						<Trans>
							Could not reach Hugging Face. Check your connection, then download
							it again.
						</Trans>
					</span>
				) : status === "disk-full" ? (
					<span role="alert" className="text-destructive">
						<Trans>
							The disk is full. Free some space, then download it again.
						</Trans>
					</span>
				) : status === "failed" ? (
					<span role="alert" className="text-destructive">
						<Trans>Download failed</Trans>
					</span>
				) : isGated ? (
					<Trans>
						You need to accept its license on Hugging Face before you download
						it.
					</Trans>
				) : freeDiskBytes === null ? (
					<Trans>It is not on this machine yet.</Trans>
				) : (
					<Trans>
						It is not on this machine yet. You have {formatBytes(freeDiskBytes)}{" "}
						of free disk space.
					</Trans>
				)}
			</p>
		</section>
	);
}
