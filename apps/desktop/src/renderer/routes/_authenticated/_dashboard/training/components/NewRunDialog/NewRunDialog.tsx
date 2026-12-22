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
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import {
	GuidedRunFields,
	type TrainingRecipe,
} from "./components/GuidedRunFields";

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
	const [recipe, setRecipe] = useState<TrainingRecipe>("linear-regression");
	const [draft, setDraft] = useState<GuidedRun | null>(null);
	const isTinyText = recipe === "tiny-text";
	const [reviewing, setReviewing] = useState(false);
	const showSpec = advanced || !guidedAvailable;
	const projectId =
		(projects.some(({ id }) => id === chosenProjectId)
			? chosenProjectId
			: "") || (projects.length === 1 ? (projects[0]?.id ?? "") : "");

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
				model: String(form.get("model") ?? "").trim() || undefined,
				dataset: String(form.get("dataset") ?? "").trim() || undefined,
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
							<Trans>New training run</Trans>
						</DialogTitle>
						<DialogDescription>
							<Trans>
								Choose a project and review the run before adding it to the
								local queue.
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
						<section className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
							<h2 className="font-medium">
								<Trans>Review</Trans>
							</h2>
							<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
								<dt className="text-muted-foreground">
									<Trans>Name</Trans>
								</dt>
								<dd className="break-words">{draft.name}</dd>
								<dt className="text-muted-foreground">
									<Trans>Recipe</Trans>
								</dt>
								<dd>
									{isTinyText ? (
										<Trans>Tiny text model</Trans>
									) : draft.recipe === "linear-regression" ? (
										<Trans>Linear regression</Trans>
									) : (
										<Trans>Project script</Trans>
									)}
								</dd>
								<dt className="text-muted-foreground">
									<Trans>Device</Trans>
								</dt>
								<dd>
									{draft.recipe === "project-script" &&
									draft.gpuIds.length > 0 ? (
										(compute?.gpus.find(({ id }) => id === draft.gpuIds[0])
											?.name ?? draft.gpuIds.join(", "))
									) : (
										<Trans>CPU</Trans>
									)}
								</dd>
								{draft.recipe === "project-script" && draft.model && (
									<>
										<dt className="text-muted-foreground">
											<Trans>Model</Trans>
										</dt>
										<dd className="break-words">{draft.model}</dd>
									</>
								)}
								{draft.recipe === "project-script" && draft.dataset && (
									<>
										<dt className="text-muted-foreground">
											<Trans>Dataset</Trans>
										</dt>
										<dd className="break-words">{draft.dataset}</dd>
									</>
								)}
							</dl>
							{draft.recipe === "project-script" && (
								<AnvilDisclosure
									label={<Trans>Command</Trans>}
									className="text-muted-foreground text-sm"
								>
									<pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs">
										{[draft.command, ...draft.args].join("\n")}
									</pre>
								</AnvilDisclosure>
							)}
						</section>
					) : (
						<GuidedRunFields
							recipe={recipe}
							onRecipe={setRecipe}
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
