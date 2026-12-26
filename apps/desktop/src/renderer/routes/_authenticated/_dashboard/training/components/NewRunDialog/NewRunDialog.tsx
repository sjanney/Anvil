import {
	type GuidedRun,
	guidedRunSchema,
	type RunPlace,
	type RunSpec,
	runSpecSchema,
	type TrainingCompute,
	type TrainingLimits,
	tinyTextModelSpec,
} from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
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
import { type FormEvent, type ReactNode, useState } from "react";
import { LuBot, LuFolderPlus } from "react-icons/lu";
import type { AnvilPlaces } from "../../../hooks/useAnvilPlaces";
import { usePlaceName } from "../../../hooks/usePlaceName";
import { rentedGpus } from "../../../utils/paidRun";
import { useDraftState } from "../../hooks/useDraftState";
import { FieldIssue, type Issue } from "../FieldIssue";
import {
	FINE_TUNE_DEFAULTS,
	type FineTuneDraft,
} from "./components/FineTuneFields";
import {
	GuidedRunFields,
	type TrainingRecipe,
} from "./components/GuidedRunFields";
import { RunOnList } from "./components/RunOnList";
import { RunReview } from "./components/RunReview";
import { TimeLimitSelect } from "./components/TimeLimitSelect";
import { placeOptions } from "./utils/placeOptions";

const PAID_MINUTES = 120;

export type LaunchInput = {
	projectId: string;
	/** Absent for a run on this machine. */
	place?: RunPlace;
	/** For guided runs only. A run spec has its own limits. */
	maxMinutes?: number;
} & ({ spec: RunSpec } | { run: GuidedRun });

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
	/** What Anvil copies from the project when the run starts. */
	filesToSave?: (projectId: string) => ReactNode;
	/** Fills the fine-tuning form, for example from the dataset list. */
	initialFineTune?: Partial<FineTuneDraft>;
	downloadedModels?: string[];
	isLaunching: boolean;
	launchError: string | null;
	compute?:
		| (TrainingCompute & {
				interpreter?: string | null;
				limits?: TrainingLimits;
		  })
		| null;
	/** Without it, or with an older host, a run trains on this machine. */
	places?: Pick<
		AnvilPlaces,
		"support" | "machines" | "providers" | "gpus" | "costs"
	>;
	guidedAvailable: boolean;
	onLaunch: (input: LaunchInput) => void;
	onAskAgent: () => void;
	onAddProject: () => void;
	/** Offers the packages that a fine-tune on this machine needs. */
	setup?: ReactNode;
	/** Shows the problems of the dataset before the run starts. */
	dataCheck?: (input: { projectId: string; dataset: string }) => ReactNode;
	/** Set to keep what was typed after the dialog closes. */
	draftKey?: string;
}

function specProblem(text: string): "json" | Issue[] | null {
	let json: unknown;
	try {
		json = JSON.parse(text);
	} catch {
		return "json";
	}
	return runSpecSchema.safeParse(json).error?.issues ?? null;
}

function parseSpec(text: string) {
	try {
		return runSpecSchema.safeParse(JSON.parse(text)).data ?? null;
	} catch {
		return null;
	}
}

export function NewRunDialog({
	open,
	onOpenChange,
	projects,
	defaultProjectId,
	filesToSave,
	initialFineTune,
	downloadedModels = [],
	isLaunching,
	launchError,
	compute,
	places,
	guidedAvailable,
	onLaunch,
	onAskAgent,
	onAddProject,
	setup,
	dataCheck,
	draftKey,
}: NewRunDialogProps) {
	const { t } = useLingui();
	const { formatCurrency } = useFormat();
	const placeName = usePlaceName();
	const kept = (field: string) => (draftKey ? `${draftKey}.${field}` : null);
	const [chosenPlace, setPlace] = useDraftState(kept("place"), "local");
	const [chosenMinutes, setMinutes] = useDraftState<number | null>(
		kept("minutes"),
		null,
	);
	const [chosenProjectId, setChosenProjectId] = useDraftState(
		kept("projectId"),
		"",
	);
	const [spec, setSpec] = useDraftState(kept("spec"), "");
	const [problem, setProblem] = useState<ReturnType<typeof specProblem>>(null);
	const [issues, setIssues] = useState<Record<string, Issue>>({});
	const [advanced, setAdvanced] = useDraftState(kept("advanced"), false);
	const [recipe, setRecipe] = useDraftState<TrainingRecipe>(
		kept("recipe"),
		"lora",
	);
	const [fineTune, setFineTune] = useDraftState<FineTuneDraft>(
		kept("fineTune"),
		{ ...FINE_TUNE_DEFAULTS, ...initialFineTune },
	);
	const [draft, setDraft] = useState<GuidedRun | null>(null);
	const isTinyText = recipe === "tiny-text";
	const [reviewing, setReviewing] = useState(false);
	const showSpec = advanced || !guidedAvailable;
	const hostMinutes = compute?.limits?.maxRunMinutes;
	const withinHost = (minutes: number) =>
		Math.min(minutes, hostMinutes ?? minutes);
	const written = showSpec ? parseSpec(spec) : null;
	const options =
		places?.support === "ready"
			? placeOptions({
					...places,
					maxMinutes: withinHost(
						Math.min(
							chosenMinutes ?? PAID_MINUTES,
							written?.limits?.maxMinutes ?? Number.POSITIVE_INFINITY,
						),
					),
					gpuCount: written ? rentedGpus(written) : 1,
				})
			: [];
	const selected = options.find(({ key }) => key === chosenPlace);
	const isRemote = !!selected && selected.place.kind !== "local";
	const isPaid = selected?.place.kind === "provider";
	const place = isRemote ? selected.place : undefined;
	const minutes =
		chosenMinutes !== null
			? withinHost(chosenMinutes)
			: isPaid
				? withinHost(PAID_MINUTES)
				: null;
	const hasTimeLimit = !!places && places.support !== "old";
	const cost = formatCurrency(selected?.maxUsd ?? 0);
	const launchPlace = place ? { place } : {};
	const projectId =
		[chosenProjectId, defaultProjectId].find((id) =>
			projects.some((project) => project.id === id),
		) ??
		projects[0]?.id ??
		"";

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!projectId || isLaunching || selected?.problem) return;
		if (!showSpec) {
			if (reviewing && draft) {
				onLaunch({
					projectId,
					run: draft,
					...launchPlace,
					...(hasTimeLimit && minutes !== null ? { maxMinutes: minutes } : {}),
				});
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
				// Another machine does not have the Python path of this one.
				command: isTinyText
					? isRemote
						? "python3"
						: (compute?.interpreter ?? "python3")
					: form.get("command"),
				args: isTinyText
					? starter?.args
					: String(form.get("args") ?? "")
							.split(/\r?\n/)
							.filter((line) => line !== ""),
				gpuIds:
					!isRemote && typeof device === "string" && device !== "cpu"
						? [Number(device)]
						: [],
			});
			setIssues(
				Object.fromEntries(
					parsed.error?.issues
						.toReversed()
						.map((issue) => [String(issue.path[0]), issue]) ?? [],
				),
			);
			if (!parsed.success) return;
			setDraft(parsed.data);
			setReviewing(true);
			return;
		}
		const found = specProblem(spec);
		setProblem(found);
		if (found) return;
		if (!written) return;
		const limit =
			minutes === null
				? null
				: Math.min(minutes, written.limits?.maxMinutes ?? minutes);
		onLaunch({
			projectId,
			spec:
				limit === null
					? written
					: { ...written, limits: { ...written.limits, maxMinutes: limit } },
			...launchPlace,
		});
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				// The dialog shows if the launch failed, and stops a second one.
				if (!next && isLaunching) return;
				if (!next) {
					setReviewing(false);
					setProblem(null);
					setIssues({});
				}
				onOpenChange(next);
			}}
		>
			<DialogContent
				className="max-h-[90vh] scroll-pb-20 overflow-y-auto rounded-2xl sm:max-w-2xl"
				// The menu that opens this dialog takes the focus back while it closes.
				onFocusOutside={(event) => event.preventDefault()}
			>
				{/* The app says what is wrong, in its language. */}
				<form onSubmit={submit} noValidate className="flex flex-col gap-5">
					<DialogHeader>
						<DialogTitle>
							<Trans>New run</Trans>
						</DialogTitle>
						<DialogDescription>
							<Trans>
								Fine-tune an open model on your data, or run your own training
								script.
							</Trans>
						</DialogDescription>
					</DialogHeader>

					<div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-y-1">
						<Label htmlFor="anvil-run-project" className="min-h-6">
							<Trans>Project</Trans>
						</Label>
						{projects.length === 0 ? (
							<div className="col-span-2 flex items-center justify-between gap-3 rounded-md border border-dashed px-3 py-2.5">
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
								<SelectTrigger
									id="anvil-run-project"
									className="col-span-2 w-full"
								>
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
						{/* After the project, which gets the focus when the dialog opens. */}
						{guidedAvailable && !reviewing && (
							<Button
								type="button"
								variant="ghost"
								size="xs"
								className="col-start-2 row-start-1 -mr-2 text-muted-foreground"
								onClick={() => {
									setAdvanced(!advanced);
									setProblem(null);
									setIssues({});
								}}
							>
								{showSpec ? (
									<Trans>Guided setup</Trans>
								) : (
									<Trans>Write a run spec</Trans>
								)}
							</Button>
						)}
					</div>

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
								aria-describedby={problem ? "anvil-run-spec-error" : undefined}
								placeholder={EXAMPLE_SPEC}
								onChange={(event) => {
									setSpec(event.target.value);
									setProblem(null);
								}}
								className="min-h-48 font-mono text-xs leading-5"
							/>
							{problem === "json" ? (
								<FieldError id="anvil-run-spec-error" className="text-xs">
									<Trans>The run spec is not valid JSON.</Trans>
								</FieldError>
							) : (
								problem && (
									<ul id="anvil-run-spec-error" className="space-y-1">
										{problem.map((issue) => (
											<li
												key={`${issue.path.join(".")}:${issue.code}`}
												className="flex flex-wrap items-baseline gap-x-2"
											>
												{issue.path.length > 0 && (
													<code className="text-muted-foreground text-xs">
														{issue.path.join(".")}
													</code>
												)}
												<FieldIssue issue={issue} />
											</li>
										))}
									</ul>
								)
							)}
						</div>
					) : reviewing && draft ? (
						<>
							<RunReview
								draft={draft}
								recipe={recipe}
								compute={compute}
								paid={isPaid ? selected : undefined}
								placeName={placeName(place, places)}
								maxMinutes={minutes}
							/>
							{draft.recipe === "lora" &&
								dataCheck?.({ projectId, dataset: draft.dataset })}
						</>
					) : (
						<GuidedRunFields
							recipe={recipe}
							onRecipe={(next) => {
								setRecipe(next);
								setDraft(null);
								setIssues({});
							}}
							fineTune={fineTune}
							onFineTune={setFineTune}
							downloadedModels={downloadedModels}
							compute={compute}
							draft={draft}
							isRemote={isRemote}
							draftKey={draftKey}
							issues={issues}
						/>
					)}
					{projectId && filesToSave?.(projectId)}
					{!reviewing && hasTimeLimit && (
						<div className="grid gap-4 sm:grid-cols-2">
							<TimeLimitSelect
								value={minutes}
								hostMinutes={hostMinutes}
								onChange={setMinutes}
							/>
						</div>
					)}
					{!reviewing && options.length > 0 && (
						<RunOnList
							options={options}
							selected={selected?.key ?? "local"}
							localName={
								compute?.appleGpu?.name ?? compute?.gpus[0]?.name ?? null
							}
							costs={places?.costs}
							onSelect={setPlace}
						/>
					)}
					{places?.support === "error" && (
						<p className="text-muted-foreground text-xs">
							<Trans>
								Anvil could not load other machines, so this run trains on this
								machine.
							</Trans>
						</p>
					)}
					{!showSpec && recipe === "lora" && !isRemote && setup}
					{launchError !== null && (
						<FieldError className="text-xs">{launchError}</FieldError>
					)}

					<DialogFooter className="-mx-6 -mb-6 sticky -bottom-6 z-10 items-center border-border border-t bg-background px-6 py-3.5 sm:justify-between">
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
								disabled={isLaunching}
								onClick={onAskAgent}
							>
								<LuBot className="size-3.5" />
								<Trans>Ask the agent instead</Trans>
							</Button>
						)}
						<Button
							type="submit"
							size="sm"
							onKeyDown={(event) => {
								// A held Enter on Review must not press Start.
								if (event.repeat) event.preventDefault();
							}}
							onClick={(event) => {
								// The second click of a double click.
								if (event.detail > 1) event.preventDefault();
							}}
							disabled={
								!projectId ||
								(showSpec && !spec.trim()) ||
								isLaunching ||
								!!selected?.problem
							}
						>
							{(showSpec || reviewing) && isPaid ? (
								<Trans>Start, up to {cost}</Trans>
							) : showSpec || reviewing ? (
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
