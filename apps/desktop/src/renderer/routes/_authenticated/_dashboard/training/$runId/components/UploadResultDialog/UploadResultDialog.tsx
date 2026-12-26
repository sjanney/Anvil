import { Plural, Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Skeleton } from "@superset/ui/skeleton";
import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { ResultFiles } from "../ResultFiles";

type Files = ComponentProps<typeof ResultFiles>;
type Problem =
	| "no-library"
	| "signed-out"
	| "offline"
	| "no-write-access"
	| "not-empty"
	| "not-private"
	| "failed";

const NO_MODEL = "none";
/** The rules of Hugging Face, which the host checks again. */
const VALID_NAME = /^(?![.-])(?!.*(?:--|\.\.))[\w.-]{1,96}(?<![.-])$/;

/** `Qwen 4B · LoRA` becomes `Qwen-4B-LoRA`. */
function repositoryName(runName: string) {
	return runName
		.replace(/[^A-Za-z0-9_.]+/g, "-")
		.replace(/\.{2,}/g, ".")
		.slice(0, 60)
		.replace(/^[.-]+|[.-]+$/g, "");
}

/** Shows what would go to Hugging Face, and sends it only when asked. */
export function UploadResultDialog({
	runName,
	plan,
	state,
	error,
	isStarting,
	onUpload,
	onCancelUpload,
	onRefresh,
	onClose,
}: {
	runName: string;
	/** Undefined while it loads. */
	plan:
		| {
				account: { name: string } | { problem: Problem };
				files: Files["files"];
				leftOut: Files["leftOut"];
				checkpoints: { name: string; files: Files["files"] }[];
		  }
		| undefined;
	state:
		| { status: "uploading" | "uploaded"; repo: string }
		| { status: "canceled" }
		| { status: "failed"; problem: Problem }
		| null;
	error: string | null;
	isStarting: boolean;
	onUpload: (target: {
		account: string;
		name: string;
		checkpoint?: string;
	}) => void;
	onCancelUpload: () => void;
	/** Looks again if the person signed in. */
	onRefresh: () => void;
	onClose: () => void;
}) {
	const id = useId();
	const [name, setName] = useState(() => repositoryName(runName));
	const [chosen, setChosen] = useState<string>();
	const account = plan && "name" in plan.account ? plan.account.name : null;
	const checkpoint =
		chosen === NO_MODEL
			? undefined
			: (plan?.checkpoints.find((entry) => entry.name === chosen) ??
				plan?.checkpoints[0]);
	const problem =
		plan && "problem" in plan.account
			? plan.account.problem
			: state?.status === "failed"
				? state.problem
				: null;
	const isUploading = state?.status === "uploading";
	const isUploaded = state?.status === "uploaded";
	const showsForm = account !== null && !isUploading && !isUploaded;
	const repo = isUploading || isUploaded ? state.repo : "";
	const files = [...(plan?.files ?? []), ...(checkpoint?.files ?? [])];
	return (
		<Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>
						<Trans>Upload to Hugging Face</Trans>
					</DialogTitle>
					<DialogDescription className="break-words">
						{runName}
					</DialogDescription>
				</DialogHeader>
				{(error || problem) && !isUploading && !isUploaded && (
					<p role="alert" className="text-[13px] text-destructive">
						{error ?? (problem && <ProblemText problem={problem} />)}
					</p>
				)}
				{!plan && !error && !isUploading && !isUploaded && (
					<Skeleton className="h-48 w-full" />
				)}
				{isUploading && (
					<div className="space-y-1 text-[13px]">
						<p className="break-all">
							<Trans>Uploading to {repo}</Trans>
						</p>
						<p className="text-muted-foreground">
							<Trans>
								You can close this window. The upload stops if you quit Anvil.
							</Trans>
						</p>
					</div>
				)}
				{isUploaded && (
					<p className="break-all text-[13px]">
						<Trans>Uploaded to {repo}</Trans>
					</p>
				)}
				{showsForm && plan && (
					<form
						id={id}
						className="min-w-0 space-y-4"
						onSubmit={(event) => {
							event.preventDefault();
							if (VALID_NAME.test(name) && !isStarting)
								onUpload({ account, name, checkpoint: checkpoint?.name });
						}}
					>
						<div className="space-y-1.5">
							<Label htmlFor={`${id}-name`}>
								<Trans>Repository</Trans>
							</Label>
							<div className="flex items-center gap-1.5 text-[13px]">
								<span className="text-muted-foreground">{account}/</span>
								<Input
									id={`${id}-name`}
									value={name}
									aria-invalid={!VALID_NAME.test(name)}
									onChange={(event) => setName(event.target.value)}
								/>
							</div>
						</div>
						{plan.checkpoints.length > 0 && (
							<div className="space-y-1.5">
								<Label htmlFor={`${id}-model`}>
									<Trans>Model</Trans>
								</Label>
								<Select
									value={checkpoint?.name ?? NO_MODEL}
									onValueChange={setChosen}
								>
									<SelectTrigger id={`${id}-model`} size="sm">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{plan.checkpoints.map((entry) => (
											<SelectItem key={entry.name} value={entry.name}>
												{entry.name}
											</SelectItem>
										))}
										<SelectItem value={NO_MODEL}>
											<Trans>No model, only the result</Trans>
										</SelectItem>
									</SelectContent>
								</Select>
							</div>
						)}
						<ResultFiles
							title={
								<Plural
									value={files.length}
									one="# file to upload"
									other="# files to upload"
								/>
							}
							files={files}
							leftOut={plan.leftOut}
						/>
						<p className="text-[13px] text-muted-foreground">
							<Trans>
								The repository is private. Read the files before you make it
								public: a model can repeat its training data, and the search for
								keys can miss one.
							</Trans>
						</p>
					</form>
				)}
				<DialogFooter>
					{isUploading && (
						<Button type="button" variant="outline" onClick={onCancelUpload}>
							<Trans>Cancel upload</Trans>
						</Button>
					)}
					<Button type="button" variant="outline" onClick={onClose}>
						{isUploading || isUploaded ? (
							<Trans>Close</Trans>
						) : (
							<Trans>Cancel</Trans>
						)}
					</Button>
					{isUploaded && (
						<Button asChild>
							<a
								href={`https://huggingface.co/${repo}`}
								target="_blank"
								rel="noreferrer"
							>
								<Trans>Open on Hugging Face</Trans>
							</a>
						</Button>
					)}
					{plan && account === null && !isUploading && !isUploaded && (
						<Button type="button" onClick={onRefresh}>
							<Trans>Check again</Trans>
						</Button>
					)}
					{showsForm && (
						<Button
							type="submit"
							form={id}
							disabled={!VALID_NAME.test(name) || isStarting}
						>
							<Trans>Upload</Trans>
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

function ProblemText({ problem }: { problem: Problem }) {
	const texts: Record<Problem, ReactNode> = {
		"no-library": (
			<Trans>
				Set up training in Compute first. It installs what the upload needs.
			</Trans>
		),
		"signed-out": (
			<Trans>
				Sign in first: run "hf auth login" in a terminal, with a token that can
				write.
			</Trans>
		),
		offline: <Trans>Anvil cannot reach Hugging Face.</Trans>,
		"no-write-access": (
			<Trans>
				Your Hugging Face token cannot write. Sign in again with one that can.
			</Trans>
		),
		"not-empty": (
			<Trans>This repository already has files. Choose another name.</Trans>
		),
		"not-private": (
			<Trans>This repository is public. Choose another name.</Trans>
		),
		failed: <Trans>The upload failed. Try again.</Trans>,
	};
	return texts[problem];
}
