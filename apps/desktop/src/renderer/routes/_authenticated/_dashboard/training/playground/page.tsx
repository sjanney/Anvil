import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { Label } from "@superset/ui/label";
import { Textarea } from "@superset/ui/textarea";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { FormEvent } from "react";
import { LuArrowRight, LuMessageSquare, LuSend } from "react-icons/lu";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { ModelIcon } from "../../components/ModelIcon";
import { DownloadedModelOptions } from "../components/DownloadedModelOptions";
import { TrainingNavigation } from "../components/TrainingNavigation";
import { TrainingWorkspace } from "../components/TrainingWorkspace";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/playground/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): { model: string; checkpointRunId?: string } => ({
		model: typeof search.model === "string" ? search.model : "",
		checkpointRunId:
			typeof search.checkpointRunId === "string"
				? search.checkpointRunId
				: undefined,
	}),
	component: TrainingPlaygroundPage,
});

function TrainingPlaygroundPage() {
	const { t } = useLingui();
	const { model, checkpointRunId } = Route.useSearch();
	const { client } = useAnvilHost();
	const generate = useMutation({
		mutationFn: async ({
			prompt,
			models,
		}: {
			prompt: string;
			models: string[];
		}) => {
			if (!client) throw new Error(t`The host service is not running`);
			const results: { model: string; text?: string; error?: string }[] = [];
			for (const id of models) {
				try {
					const { text } = await client.anvilRuns.playground.mutate({
						model: id,
						checkpointRunId: id === model ? checkpointRunId : undefined,
						prompt,
					});
					results.push({ model: id, text });
				} catch (failure) {
					results.push({ model: id, error: errorMessage(failure) });
				}
			}
			return results;
		},
	});

	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = new FormData(event.currentTarget);
		const prompt = String(form.get("prompt") ?? "").trim();
		const models = [
			...new Set(
				form
					.getAll("model")
					.map(String)
					.map((id) => id.trim())
					.filter(Boolean),
			),
		];
		if (prompt && models.length && !generate.isPending)
			generate.mutate({ prompt, models });
	}

	return (
		<TrainingWorkspace tabs={<TrainingNavigation />}>
			<AnvilSectionIntro
				title={<Trans>Playground</Trans>}
				actions={
					<Button asChild variant="outline" size="sm">
						<Link to="/training/models">
							<Trans>Browse models</Trans>
							<LuArrowRight aria-hidden />
						</Link>
					</Button>
				}
			/>
			<form
				onSubmit={submit}
				className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card"
			>
				<DownloadedModelOptions id="playground-downloaded-models" />
				<div className="border-border border-b bg-background/60 p-4">
					<div className="grid min-w-0 flex-1 gap-3 @min-[520px]:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="playground-model">
								{checkpointRunId ? (
									<Trans>Checkpoint</Trans>
								) : (
									<Trans>Model</Trans>
								)}
							</Label>
							<Input
								id="playground-model"
								name="model"
								list="playground-downloaded-models"
								key={model}
								defaultValue={model}
								readOnly={!!checkpointRunId}
								required
								maxLength={192}
								placeholder={t`For example Qwen/Qwen3-0.6B`}
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="playground-comparison">
								<Trans>Comparison model</Trans>
							</Label>
							<Input
								id="playground-comparison"
								name="model"
								list="playground-downloaded-models"
								maxLength={192}
								placeholder={t`Optional`}
							/>
						</div>
					</div>
				</div>
				<section className="flex min-h-56 min-w-0 flex-1 flex-col gap-3 p-4 sm:p-5">
					<h2 className="font-medium text-lg">
						<Trans>Results</Trans>
					</h2>
					{generate.isPending ? (
						<output className="m-auto text-muted-foreground text-sm">
							<Trans>Running</Trans>
						</output>
					) : generate.error ? (
						<p role="alert" className="text-destructive text-sm">
							{errorMessage(generate.error)}
						</p>
					) : generate.data ? (
						<div className="grid flex-1 gap-3 @min-[620px]:grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
							{generate.data.map((result) => (
								<section
									key={result.model}
									className="min-w-0 rounded-lg border border-border bg-background"
								>
									<div className="flex items-center gap-2 border-border border-b px-3.5 py-2.5">
										<ModelIcon id={result.model} className="size-7" />
										<h3 className="break-all font-medium text-sm">
											{result.model}
										</h3>
									</div>
									{result.error ? (
										<p role="alert" className="p-4 text-destructive text-sm">
											{result.error}
										</p>
									) : (
										<p className="select-text whitespace-pre-wrap break-words p-4 text-sm leading-relaxed">
											{result.text}
										</p>
									)}
								</section>
							))}
						</div>
					) : (
						<div className="m-auto flex flex-col items-center gap-3 py-5 text-center text-muted-foreground text-sm">
							<span className="grid size-10 place-items-center rounded-xl border border-border bg-background">
								<LuMessageSquare
									aria-hidden
									className="size-5 text-[var(--anvil-ink-blue)]"
								/>
							</span>
							<Trans>Submit a prompt</Trans>
						</div>
					)}
				</section>
				<div className="space-y-2 border-border border-t bg-background/60 p-4">
					<Label htmlFor="playground-prompt">
						<Trans>Prompt</Trans>
					</Label>
					<div className="flex flex-wrap items-end gap-3">
						<Textarea
							id="playground-prompt"
							name="prompt"
							className="min-h-[4.5rem] min-w-40 flex-1 resize-y rounded-lg bg-background"
							required
							maxLength={4096}
							rows={2}
							placeholder={t`What should the models answer?`}
						/>
						<Button type="submit" disabled={!client || generate.isPending}>
							<LuSend aria-hidden className="size-3.5" />
							{generate.isPending ? (
								<Trans>Running</Trans>
							) : (
								<Trans>Generate</Trans>
							)}
						</Button>
					</div>
				</div>
			</form>
		</TrainingWorkspace>
	);
}
