import {
	type GuidedRun,
	guidedRunSchema,
	type RunSpec,
	runSpecSchema,
	type TrainingCompute,
	tinyTextModelSpec,
} from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@superset/ui/dialog";
import { FieldError } from "@superset/ui/field";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Textarea } from "@superset/ui/textarea";
import { type FormEvent, useState } from "react";
import { LuBot, LuFolderPlus } from "react-icons/lu";
import {
	FINE_TUNE_DEFAULTS,
	type FineTuneDraft,
} from "./components/FineTuneFields";
import {
	GuidedRunFields,
	type TrainingRecipe,
} from "./components/GuidedRunFields";
import { RunReview } from "./components/RunReview";

export const EXAMPLE_SPEC = JSON.stringify(
	{
		version: 1,
		name: "Linear regression",
		command: "python3",
		args: ["-u", "docs/anvil/starter/linear_regression.py"],
	},
	null,
	2,
);

interface NewRunDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	projects: { id: string; name: string }[];
	defaultProjectId?: string;
	/** Fills the fine-tuning form, for example from the dataset list. */
	initialFineTune?: Partial<FineTuneDraft>;
	downloadedModels?: string[];
	isLaunching: boolean;
	launchError: string | null;
	compute?: (TrainingCompute & { interpreter?: string | null }) | null;
	guidedAvailable: boolean;
	onLaunch: (
		input: { projectId: string } & ({ spec: RunSpec } | { run: GuidedRun }),
	) => void;
	onAskAgent: () => void;
	onAddProject: () => void;
}

function specProblem(text: string): string | null {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return "json";
	}
	const parsed = runSpecSchema.safeParse(json);
	return parsed.success
		? null
		: parsed.error.issues
				.map((issue) =>
					issue.path.length > 0
						? `${issue.path.join(".")}: ${issue.message}`
						: issue.message,
				)
				.join("\n");
}

export function NewRunDialog({
	open,
	onOpenChange,
	projects,
	defaultProjectId,
	initialFineTune,
	downloadedModels = [],
	isLaunching,
	launchError,
	compute,
	guidedAvailable,
	onLaunch,
	onAskAgent,
	onAddProject,
}: NewRunDialogProps) {
	const { t } = useLingui();
	const [chosenProjectId, setChosenProjectId] = useState("");
	const [spec, setSpec] = useState("");
	const [problem, setProblem] = useState<string | null>(null);
	const [advanced, setAdvanced] = useState(false);
	const [recipe, setRecipe] = useState<TrainingRecipe>("lora");
	const [fineTune, setFineTune] = useState<FineTuneDraft>({
		...FINE_TUNE_DEFAULTS,
		...initialFineTune,
	});
	const [draft, setDraft] = useState<GuidedRun | null>(null);
	const isTinyText = recipe === "tiny-text";
	const [reviewing, setReviewing] = useState(false);
	const showSpec = advanced || !guidedAvailable;
	const projectId =
		[chosenProjectId, defaultProjectId].find((id) =>
			projects.some((project) => project.id === id),
		) ??
		projects[0]?.id ??
		"";

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!projectId || isLaunching) return;
		if (!showSpec) {
			if (reviewing && draft) {
				onLaunch({ projectId, run: draft });
				return;
			}
			const form = new FormData(event.currentTarget);
			const device = form.get("device");
			const starter = isTinyText
				? tinyTextModelSpec(
						"Tiny text model",
						compute?.interpreter ?? undefined,
					)
				: null;
			const parsed = guidedRunSchema.safeParse({
				...(recipe === "lora"
					? fineTune
					: {
							model: String(form.get("model") ?? "").trim() || undefined,
							dataset: String(form.get("dataset") ?? "").trim() || undefined,
						}),
				recipe: isTinyText ? "project-script" : recipe,
				name: form.get("name"),
				command: isTinyText
					? (compute?.interpreter ?? "python3")
					: form.get("command"),
				args: isTinyText
					? starter?.args
					: String(form.get("args") ?? "")
							.split(/\r?\n/)
							.filter((line) => line !== ""),
				gpuIds:
					typeof device === "string" && device !== "cpu"
						? [Number(device)]
						: [],
			});
			setProblem(
				parsed.success
					? null
					: parsed.error.issues
							.map(({ path, message }) => `${path.join(".")}: ${message}`)
							.join("\n"),
			);
			if (!parsed.success) return;
			setDraft(parsed.data);
			setReviewing(true);
			return;
		}
		const found = specProblem(spec);
		setProblem(found);
		if (found) return;
		onLaunch({ projectId, spec: runSpecSchema.parse(JSON.parse(spec)) });
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) {
					setReviewing(false);
					setProblem(null);
				}
				onOpenChange(next);
			}}
		>
			<DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
				<form onSubmit={submit} className="flex flex-col gap-5">
					<DialogHeader>
						<DialogTitle>
							<Trans>New run</Trans>
						</DialogTitle>
						<DialogDescription>
							<Trans>
								Fine-tune an open model on your data, or run your own training
								script on this machine.
							</Trans>
						</DialogDescription>
					</DialogHeader>

					<div className="flex flex-col gap-2">
						<Label htmlFor="anvil-run-project">
							<Trans>Project</Trans>
						</Label>
						{projects.length === 0 ? (
							<div className="flex items-center justify-between gap-3 rounded-md border border-dashed px-3 py-2.5">
								<p className="text-muted-foreground text-sm">
									<Trans>No projects on this machine yet.</Trans>
								</p>
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={onAddProject}
								>
									<LuFolderPlus className="size-3.5" />
									<Trans>Add project folder</Trans>
								</Button>
							</div>
						) : (
							<Select
								value={projectId}
								onValueChange={setChosenProjectId}
								disabled={reviewing || isLaunching}
							>
								<SelectTrigger id="anvil-run-project" className="w-full">
									<SelectValue placeholder={t`Select a project`} />
								</SelectTrigger>
								<SelectContent>
									{projects.map((project) => (
										<SelectItem key={project.id} value={project.id}>
											{project.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						)}
					</div>

					{guidedAvailable && !reviewing && (
						<div className="flex justify-end border-border border-t pt-2">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={() => {
									setAdvanced(!advanced);
									setProblem(null);
								}}
							>
								{showSpec ? (
									<Trans>Guided setup</Trans>
								) : (
									<Trans>Write a run spec</Trans>
								)}
							</Button>
						</div>
					)}
					{showSpec ? (
						<div className="flex flex-col gap-2">
							<div className="flex items-center justify-between gap-2">
								<Label htmlFor="anvil-run-spec">
									<Trans>Run spec</Trans>
								</Label>
								<Button
									type="button"
									variant="ghost"
									size="xs"
									className="-mr-2 text-muted-foreground"
									onClick={() => {
										setSpec(EXAMPLE_SPEC);
										setProblem(null);
									}}
								>
									<Trans>Use example</Trans>
								</Button>
							</div>
							<Textarea
								id="anvil-run-spec"
								value={spec}
								spellCheck={false}
								aria-invalid={problem !== null}
								placeholder={EXAMPLE_SPEC}
								onChange={(event) => {
									setSpec(event.target.value);
									setProblem(null);
								}}
								className="min-h-48 font-mono text-xs leading-5"
							/>
						</div>
					) : reviewing && draft ? (
						<RunReview draft={draft} recipe={recipe} compute={compute} />
					) : (
						<GuidedRunFields
							recipe={recipe}
							onRecipe={(next) => {
								setRecipe(next);
								setDraft(null);
							}}
							fineTune={fineTune}
							onFineTune={setFineTune}
							downloadedModels={downloadedModels}
							compute={compute}
							draft={draft}
						/>
					)}
					{problem !== null && (
						<FieldError className="whitespace-pre-wrap text-xs">
							{problem === "json" ? (
								<Trans>The run spec is not valid JSON.</Trans>
							) : (
								problem
							)}
						</FieldError>
					)}
					{launchError !== null && (
						<FieldError className="text-xs">{launchError}</FieldError>
					)}

					<DialogFooter className="items-center sm:justify-between">
						{reviewing ? (
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={isLaunching}
								onClick={() => setReviewing(false)}
							>
								<Trans>Back</Trans>
							</Button>
						) : (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								className="text-muted-foreground"
								onClick={onAskAgent}
							>
								<LuBot className="size-3.5" />
								<Trans>Ask the agent instead</Trans>
							</Button>
						)}
						<Button
							type="submit"
							size="sm"
							disabled={!projectId || (showSpec && !spec.trim()) || isLaunching}
						>
							{showSpec || reviewing ? (
								<Trans>Start run</Trans>
							) : (
								<Trans>Review</Trans>
							)}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
