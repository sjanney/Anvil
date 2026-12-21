import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@superset/ui/select";
import { Textarea } from "@superset/ui/textarea";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { AnvilRunStatusBadge } from "../../components/AnvilRunStatusBadge";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { DownloadedModelOptions } from "../components/DownloadedModelOptions";
import { TrainingNavigation } from "../components/TrainingNavigation";
import { TrainingWorkspace } from "../components/TrainingWorkspace";
import { useTrainingRuns } from "../hooks/useTrainingRuns";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/evals/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): { model: string; checkpointRunId?: string; projectId?: string } => ({
		model: typeof search.model === "string" ? search.model : "",
		projectId:
			typeof search.projectId === "string" ? search.projectId : undefined,
		checkpointRunId:
			typeof search.checkpointRunId === "string"
				? search.checkpointRunId
				: undefined,
	}),
	component: TrainingEvalsPage,
});

function TrainingEvalsPage() {
	const { t } = useLingui();
	const navigate = useNavigate();
	const {
		model,
		checkpointRunId,
		projectId: sourceProjectId,
	} = Route.useSearch();
	const { client } = useAnvilHost();
	const { projects, runs } = useTrainingRuns();
	const [examples, setExamples] = useState(["first"]);
	const [projectId, setProjectId] = useState("");
	const selectedProject =
		projects.find(({ id }) => id === projectId)?.id ??
		projects.find(({ id }) => id === sourceProjectId)?.id ??
		projects[0]?.id;
	const evaluate = useMutation({
		mutationFn: async (input: {
			projectId: string;
			model: string;
			name: string;
			examples: { prompt: string; expected: string }[];
		}) => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.evaluate.mutate({
				id: crypto.randomUUID(),
				checkpointRunId,
				...input,
			});
		},
		onSuccess: (run) => {
			if (run)
				void navigate({ to: "/training/$runId", params: { runId: run.id } });
		},
	});
	const evals = runs
		.filter((run) => run.configuration?.recipe === "evaluation")
		.toSorted((a, b) => b.createdAt - a.createdAt);

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!selectedProject || evaluate.isPending) return;
		const form = new FormData(event.currentTarget);
		const input = examples.map((id) => ({
			prompt: String(form.get(`prompt-${id}`) ?? "").trim(),
			expected: String(form.get(`expected-${id}`) ?? "").trim(),
		}));
		if (input.some(({ prompt, expected }) => !prompt || !expected)) return;
		evaluate.mutate({
			projectId: selectedProject,
			name: String(form.get("name") ?? ""),
			model: String(form.get("model") ?? "").trim(),
			examples: input,
		});
	}

	return (
		<TrainingWorkspace tabs={<TrainingNavigation />}>
			<AnvilSectionIntro
				title={<Trans>Evals</Trans>}
				description={
					<Trans>
						Score a downloaded model on your own examples. Each eval runs as a
						training run.
					</Trans>
				}
			/>
			<div className="grid items-start gap-4 @min-[830px]:grid-cols-[minmax(0,2fr)_minmax(14rem,1fr)]">
				<form
					onSubmit={submit}
					className="space-y-4 rounded-xl border border-border bg-card p-4"
				>
					<h2 className="font-medium text-lg">
						<Trans>New eval</Trans>
					</h2>
					<DownloadedModelOptions id="eval-downloaded-models" />
					<div className="grid gap-3 @min-[530px]:grid-cols-3">
						<div className="space-y-2">
							<Label htmlFor="eval-name">
								<Trans>Name</Trans>
							</Label>
							<Input
								id="eval-name"
								name="name"
								maxLength={120}
								required
								placeholder={t`For example Support answers`}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="eval-model">
								{checkpointRunId ? (
									<Trans>Checkpoint</Trans>
								) : (
									<Trans>Model</Trans>
								)}
							</Label>
							<Input
								id="eval-model"
								name="model"
								list="eval-downloaded-models"
								defaultValue={model}
								readOnly={!!checkpointRunId}
								key={model}
								maxLength={192}
								required
								placeholder={t`For example Qwen/Qwen3-0.6B`}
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
					{examples.map((id) => (
						<div
							key={id}
							className="grid items-end gap-3 rounded-lg bg-muted/30 p-3 sm:grid-cols-[1fr_1fr_auto]"
						>
							<div className="space-y-2">
								<Label htmlFor={`eval-prompt-${id}`}>
									<Trans>Prompt</Trans>
								</Label>
								<Textarea
									id={`eval-prompt-${id}`}
									name={`prompt-${id}`}
									rows={2}
									required
									maxLength={1024}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor={`eval-expected-${id}`}>
									<Trans>Expected answer</Trans>
								</Label>
								<Textarea
									id={`eval-expected-${id}`}
									name={`expected-${id}`}
									rows={2}
									required
									maxLength={1024}
								/>
							</div>
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={examples.length === 1}
								onClick={() =>
									setExamples((rows) => rows.filter((row) => row !== id))
								}
							>
								<Trans>Remove</Trans>
							</Button>
						</div>
					))}
					{evaluate.error && (
						<p role="alert" className="text-destructive text-sm">
							{errorMessage(evaluate.error)}
						</p>
					)}
					<div className="flex flex-wrap justify-between gap-2">
						<Button
							type="button"
							variant="outline"
							disabled={examples.length >= 16}
							onClick={() =>
								setExamples((rows) => [...rows, crypto.randomUUID()])
							}
						>
							<Trans>Add example</Trans>
						</Button>
						<Button
							type="submit"
							disabled={!client || !selectedProject || evaluate.isPending}
						>
							<Trans>Run eval</Trans>
						</Button>
					</div>
				</form>
				<section className="rounded-xl border border-border bg-card">
					<h2 className="px-4 py-3 font-medium">
						<Trans>Recent evals</Trans>
					</h2>
					{evals.length ? (
						<ul className="divide-y divide-border border-t border-border">
							{evals.map((run) => (
								<li key={run.id}>
									<Link
										to="/training/$runId"
										params={{ runId: run.id }}
										className="flex items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-muted/30"
									>
										<span className="min-w-0">
											<span className="block truncate font-medium">
												{run.spec.name}
											</span>
											<span className="block truncate text-muted-foreground text-xs">
												{run.configuration?.model}
											</span>
										</span>
										<AnvilRunStatusBadge
											status={run.status}
											className="shrink-0"
										/>
									</Link>
								</li>
							))}
						</ul>
					) : (
						<p className="border-border border-t p-4 text-muted-foreground text-sm">
							<Trans>No runs yet</Trans>
						</p>
					)}
				</section>
			</div>
		</TrainingWorkspace>
	);
}
