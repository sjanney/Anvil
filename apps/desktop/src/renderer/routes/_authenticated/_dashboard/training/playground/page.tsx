import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Label } from "@superset/ui/label";
import { Textarea } from "@superset/ui/textarea";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type FormEvent, type KeyboardEvent, useState } from "react";
import { LuArrowRight, LuMessageSquare, LuSend } from "react-icons/lu";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { ModelPicker } from "../components/ModelPicker";
import { TestNavigation } from "../components/TestNavigation";
import { TrainingWorkspace } from "../components/TrainingWorkspace";
import { type TestModel, useTestModels } from "../hooks/useTestModels";
import {
	type PlaygroundResult,
	PlaygroundResults,
} from "./components/PlaygroundResults";

const MAX_TOKENS = 256;

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/playground/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): { model?: string; run?: string; checkpoint?: string } => ({
		model: typeof search.model === "string" ? search.model : undefined,
		run: typeof search.run === "string" ? search.run : undefined,
		checkpoint:
			typeof search.checkpoint === "string" ? search.checkpoint : undefined,
	}),
	component: TrainingPlaygroundPage,
});

function TrainingPlaygroundPage() {
	const { t } = useLingui();
	const { client } = useAnvilHost();
	const { models, initial, isLoading, baseOf } = useTestModels(
		Route.useSearch(),
	);
	const [chosen, setChosen] = useState<TestModel>();
	const [compared, setCompared] = useState<TestModel | null>();
	const model = chosen ?? initial;
	// A checkpoint is most useful next to the model it was trained from.
	const comparison = compared === undefined ? baseOf(model) : compared;
	const [session, setSession] = useState<{
		prompt: string;
		results: PlaygroundResult[];
		pending: TestModel | null;
	}>();

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const prompt = String(
			new FormData(event.currentTarget).get("prompt") ?? "",
		).trim();
		if (!prompt || !client || !model || session?.pending) return;
		const queue = [model, comparison].filter(
			(entry, index, all): entry is TestModel =>
				!!entry && all.findIndex((other) => other?.key === entry.key) === index,
		);
		const results: PlaygroundResult[] = [];
		for (const entry of queue) {
			setSession({ prompt, results: [...results], pending: entry });
			try {
				const { text } = await client.anvilRuns.playground.mutate({
					...entry.input,
					prompt,
					maxTokens: MAX_TOKENS,
				});
				results.push({ model: entry, text });
			} catch (failure) {
				results.push({ model: entry, error: errorMessage(failure) });
			}
		}
		setSession({ prompt, results, pending: null });
	}

	function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
		if (
			event.key !== "Enter" ||
			event.shiftKey ||
			event.nativeEvent.isComposing
		)
			return;
		event.preventDefault();
		event.currentTarget.form?.requestSubmit();
	}

	return (
		<TrainingWorkspace tabs={<TestNavigation />}>
			<AnvilSectionIntro
				title={<Trans>Playground</Trans>}
				description={
					<Trans>
						Ask a model something, and compare your checkpoint with the model it
						came from.
					</Trans>
				}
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
				onSubmit={(event) => void submit(event)}
				className="@container flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card"
			>
				<div className="grid min-w-0 gap-3 border-border border-b p-4 @min-[520px]:grid-cols-2">
					<div className="min-w-0 space-y-2">
						<Label htmlFor="playground-model">
							<Trans>Model</Trans>
						</Label>
						<ModelPicker
							id="playground-model"
							models={models}
							value={model}
							onSelect={(next) => {
								setChosen(next);
								setCompared(undefined);
							}}
						/>
					</div>
					<div className="min-w-0 space-y-2">
						<Label htmlFor="playground-comparison">
							<Trans>Compare with</Trans>
						</Label>
						<ModelPicker
							id="playground-comparison"
							models={models.filter(({ key }) => key !== model?.key)}
							value={comparison ?? undefined}
							onClear={() => setCompared(null)}
							onSelect={setCompared}
						/>
					</div>
				</div>
				<section className="flex min-h-56 min-w-0 flex-1 flex-col p-4 sm:p-5">
					{session ? (
						<PlaygroundResults {...session} />
					) : (
						<div className="m-auto flex max-w-sm flex-col items-center gap-3 py-5 text-center text-muted-foreground text-sm">
							<span className="grid size-10 place-items-center rounded-xl border border-border bg-background">
								<LuMessageSquare
									aria-hidden
									className="size-5 text-[var(--anvil-ink-blue)]"
								/>
							</span>
							{!isLoading && models.length === 0 ? (
								<Trans>
									Download a model or finish a training run, then try it here.
								</Trans>
							) : (
								<Trans>Write a prompt to see how the models answer.</Trans>
							)}
						</div>
					)}
				</section>
				<div className="border-border border-t p-4">
					<div className="flex items-end gap-3">
						<Textarea
							id="playground-prompt"
							name="prompt"
							aria-label={t`Prompt`}
							className="min-h-[4.5rem] min-w-40 flex-1 resize-y rounded-lg bg-background"
							required
							maxLength={4096}
							rows={2}
							onKeyDown={submitOnEnter}
							placeholder={t`What should the models answer?`}
						/>
						<Button
							type="submit"
							disabled={!client || !model || !!session?.pending}
						>
							<LuSend aria-hidden className="size-3.5" />
							{session?.pending ? (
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
