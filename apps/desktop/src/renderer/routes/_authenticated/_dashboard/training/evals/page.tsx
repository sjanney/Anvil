import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Checkbox } from "@superset/ui/checkbox";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useRef } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { ModelPicker } from "../components/ModelPicker";
import { TestNavigation } from "../components/TestNavigation";
import { TrainingWorkspace } from "../components/TrainingWorkspace";
import { clearDrafts, useDraftState } from "../hooks/useDraftState";
import { useModelLink } from "../hooks/useModelLink";
import { type TestModel, useTestModels } from "../hooks/useTestModels";
import type { TestSet } from "../hooks/useTestSets";
import { useTrainingRuns } from "../hooks/useTrainingRuns";
import type { EvalExample } from "../utils/parseExamples";
import { EvalHistory } from "./components/EvalHistory";
import { ExampleEditor, type LoadedExamples } from "./components/ExampleEditor";
import { TestSetActions } from "./components/TestSetActions";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/evals/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): {
		model?: string;
		run?: string;
		checkpoint?: string;
		projectId?: string;
	} => ({
		model: typeof search.model === "string" ? search.model : undefined,
		run: typeof search.run === "string" ? search.run : undefined,
		checkpoint:
			typeof search.checkpoint === "string" ? search.checkpoint : undefined,
		projectId:
			typeof search.projectId === "string" ? search.projectId : undefined,
	}),
	component: TrainingEvalsPage,
});

const SCORINGS = ["exact", "contains", "number", "pattern"] as const;
type Scoring = (typeof SCORINGS)[number];

function TrainingEvalsPage() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const cache = useQueryClient();
	const search = Route.useSearch();
	const { activeHostUrl, client } = useAnvilHost();
	const { projects, runs } = useTrainingRuns();
	const { models, initial, baseOf } = useTestModels(search);
	const [chosen, setChosen] = useDraftState<{
		link: string | null;
		key: string;
	} | null>("evals.model", null);
	const [rows, setRows] = useDraftState("evals.rows", ["first"]);
	const [loaded, setLoaded] = useDraftState<LoadedExamples | null>(
		"evals.loaded",
		null,
	);
	/** The test set that the examples came from. */
	const [setName, setSetName] = useDraftState("evals.setName", "");
	const [withBase, setWithBase] = useDraftState("evals.withBase", true);
	const [projectId, setProjectId] = useDraftState("evals.projectId", "");
	/** The text of the named fields of the form. */
	const [text, setText] = useDraftState<Record<string, string>>(
		"evals.text",
		{},
	);
	// A link to a model wins over the model chosen before it.
	const link = useModelLink(search);
	const model =
		(chosen && (link === null || chosen.link === link)
			? models.find(({ key }) => key === chosen.key)
			: undefined) ?? initial;
	const base = baseOf(model);
	const selectedProject =
		[projectId, search.projectId, runs[0]?.projectId].find((id) =>
			projects.some((project) => project.id === id),
		) ?? projects[0]?.id;
	const scoring = SCORINGS.find((option) => option === text.scoring) ?? "exact";
	const maxTokens = Number(text.maxTokens) || undefined;
	const examples =
		loaded?.examples ??
		rows
			.map((id) => ({
				prompt: (text[`prompt-${id}`] ?? "").trim(),
				expected: (text[`expected-${id}`] ?? "").trim(),
			}))
			.filter(({ prompt, expected }) => prompt && expected);
	/** What a failed attempt did start, so that a retry does not start it again. */
	const partial = useRef<{
		sent: string;
		runs: Map<string, { id: string } | undefined>;
	} | null>(null);
	const evaluate = useMutation({
		mutationFn: async ({
			projectId,
			scoring,
			maxTokens,
			examples,
			testSet,
			targets,
		}: {
			projectId: string;
			scoring: Scoring;
			maxTokens?: number;
			examples: EvalExample[];
			testSet?: string;
			targets: { model: TestModel; name: string }[];
		}) => {
			if (!client) throw new Error(t`The host service is not running`);
			const sent = JSON.stringify([
				projectId,
				scoring,
				maxTokens,
				testSet ?? examples,
			]);
			if (partial.current?.sent !== sent)
				partial.current = { sent, runs: new Map() };
			const { runs } = partial.current;
			const started = [];
			for (const target of targets) {
				const key = JSON.stringify([target.model.key, target.name]);
				if (!runs.has(key))
					runs.set(
						key,
						await client.anvilRuns.evaluate.mutate({
							id: crypto.randomUUID(),
							projectId,
							name: target.name,
							scoring,
							maxTokens,
							...(testSet ? { testSet } : { examples }),
							...target.model.input,
						}),
					);
				started.push(runs.get(key));
			}
			partial.current = null;
			return started;
		},
		onSuccess: (started) => {
			clearDrafts("evals.");
			void cache.invalidateQueries({
				queryKey: ["anvil-training", activeHostUrl],
			});
			const ids = started.flatMap((run) => (run ? [run.id] : []));
			if (ids.length === 1 && ids[0])
				void navigate({ to: "/training/$runId", params: { runId: ids[0] } });
			else if (ids.length > 1)
				void navigate({
					to: "/training/compare",
					search: { runs: ids.join(",") },
				});
		},
	});
	const evals = runs
		.filter((run) => run.configuration?.recipe === "evaluation")
		.toSorted((a, b) => b.createdAt - a.createdAt);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!selectedProject || !model || evaluate.isPending) return;
		const form = new FormData(event.currentTarget);
		if (!examples.length) return;
		const name = String(form.get("name") ?? "").trim();
		evaluate.mutate({
			projectId: selectedProject,
			scoring,
			maxTokens,
			examples,
			testSet:
				loaded?.testSet && `${loaded.testSet.name}@${loaded.testSet.version}`,
			targets: [
				{ model, name },
				...(base && withBase
					? [{ model: base, name: t`${name} (base model)` }]
					: []),
			],
		});
	}

	function openTestSet({ name, version, ...set }: TestSet) {
		setLoaded({
			fileName: null,
			examples: set.examples,
			testSet: { name, version, maxTokens: set.maxTokens },
		});
		setSetName(name);
		setText(({ maxTokens: _, ...others }) => ({
			...others,
			scoring: set.scoring,
		}));
	}

	function editExamples() {
		const typed = examples.map((example) => ({
			id: crypto.randomUUID(),
			...example,
		}));
		setText((all) => ({
			...all,
			...Object.fromEntries(
				typed.flatMap(({ id, prompt, expected }) => [
					[`prompt-${id}`, prompt],
					[`expected-${id}`, expected],
				]),
			),
			// A test set gave this without filling in the field.
			maxTokens: text.maxTokens ?? String(loaded?.testSet?.maxTokens ?? ""),
		}));
		setRows(typed.map(({ id }) => id));
		setLoaded(null);
	}

	return (
		<TrainingWorkspace tabs={<TestNavigation />}>
			<AnvilSectionIntro
				title={<Trans>Evals</Trans>}
				description={
					<Trans>
						Score a model on your own examples. Use examples that the model did
						not see in training.
					</Trans>
				}
			/>
			<div className="grid items-start gap-4 @min-[830px]:grid-cols-[minmax(0,2fr)_minmax(14rem,1fr)]">
				<form
					onSubmit={submit}
					onChange={(event) => {
						const { name, value } = event.target as Element as HTMLInputElement;
						if (name) setText((all) => ({ ...all, [name]: value }));
					}}
					className="@container space-y-5 rounded-xl border border-border bg-card p-4"
				>
					<div className="grid gap-4 @min-[530px]:grid-cols-2">
						<div className="min-w-0 space-y-2">
							<Label htmlFor="eval-model">
								<Trans>Model</Trans>
							</Label>
							<ModelPicker
								id="eval-model"
								models={models}
								value={model}
								onSelect={(next) => {
									setChosen({ link, key: next.key });
									setText(({ name: _, ...others }) => others);
								}}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="eval-name">
								<Trans>Name</Trans>
							</Label>
							<Input
								id="eval-name"
								name="name"
								maxLength={100}
								required
								key={model?.key}
								defaultValue={
									text.name ??
									(model
										? t`Eval of ${model.name.split("/").at(-1)}`.slice(0, 100)
										: "")
								}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="eval-scoring">
								<Trans>An answer is correct when it</Trans>
							</Label>
							<Select
								name="scoring"
								value={scoring}
								onValueChange={(scoring) =>
									setText((all) => ({ ...all, scoring }))
								}
							>
								<SelectTrigger id="eval-scoring" className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="exact">
										<Trans>Is exactly the expected answer</Trans>
									</SelectItem>
									<SelectItem value="contains">
										<Trans>Contains the expected answer</Trans>
									</SelectItem>
									<SelectItem value="number">
										<Trans>Ends with the expected number</Trans>
									</SelectItem>
									<SelectItem value="pattern">
										<Trans>Matches a regular expression</Trans>
									</SelectItem>
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="eval-max-tokens">
								<Trans>Longest answer, in tokens</Trans>
							</Label>
							<Input
								id="eval-max-tokens"
								name="maxTokens"
								key={JSON.stringify(loaded?.testSet)}
								type="number"
								min={1}
								max={2048}
								defaultValue={text.maxTokens}
								placeholder={
									loaded?.testSet?.maxTokens
										? String(loaded.testSet.maxTokens)
										: scoring === "number" || scoring === "pattern"
											? "512"
											: t`From the expected answer`
								}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="eval-project">
								<Trans>Project</Trans>
							</Label>
							<Select
								value={selectedProject ?? ""}
								onValueChange={setProjectId}
							>
								<SelectTrigger id="eval-project" className="w-full">
									<SelectValue placeholder={t`Select a project`} />
								</SelectTrigger>
								<SelectContent>
									{projects.map(({ id, name }) => (
										<SelectItem value={id} key={id}>
											{name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					<ExampleEditor
						rows={rows}
						onRowsChange={setRows}
						loaded={loaded}
						onLoad={setLoaded}
						values={text}
						onEdit={editExamples}
						actions={
							<TestSetActions
								openName={loaded?.testSet?.name}
								lastName={setName}
								examples={examples}
								scoring={scoring}
								maxTokens={maxTokens ?? loaded?.testSet?.maxTokens ?? undefined}
								onOpen={openTestSet}
								onSaved={({ name, version }) => {
									setLoaded({
										fileName: null,
										examples,
										testSet: {
											name,
											version,
											maxTokens:
												maxTokens ?? loaded?.testSet?.maxTokens ?? null,
										},
									});
									setSetName(name);
								}}
								onDeleted={() =>
									setLoaded((now) => now && { ...now, testSet: undefined })
								}
							/>
						}
					/>
					{evaluate.error && (
						<p role="alert" className="text-destructive text-sm">
							{errorMessage(evaluate.error)}
						</p>
					)}
					<div className="flex flex-wrap items-center justify-between gap-3">
						{base ? (
							<Label className="flex items-center gap-2 font-normal text-sm">
								<Checkbox
									checked={withBase}
									onCheckedChange={(checked) => setWithBase(checked === true)}
								/>
								<Trans>Also score {base.name}</Trans>
							</Label>
						) : (
							<span />
						)}
						<Button
							type="submit"
							size="sm"
							disabled={
								!client || !model || !selectedProject || evaluate.isPending
							}
						>
							<Trans>Run eval</Trans>
						</Button>
					</div>
				</form>
				<EvalHistory runs={evals} />
			</div>
		</TrainingWorkspace>
	);
}
