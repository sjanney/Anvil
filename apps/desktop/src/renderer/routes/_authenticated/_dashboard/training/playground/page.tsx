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
import { useDraftState } from "../hooks/useDraftState";
import { useModelLink } from "../hooks/useModelLink";
import { type TestModel, useTestModels } from "../hooks/useTestModels";
import {
	NO_PLAYGROUND_OPTIONS,
	PlaygroundOptions,
	playgroundOptionsInput,
} from "./components/PlaygroundOptions";
import {
	type PlaygroundResult,
	PlaygroundResults,
} from "./components/PlaygroundResults";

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
	const search = Route.useSearch();
	const { models, initial, isLoading, baseOf } = useTestModels(search);
	const [prompt, setPrompt] = useDraftState("playground.prompt", "");
	const [options, setOptions] = useDraftState(
		"playground.options",
		NO_PLAYGROUND_OPTIONS,
	);
	const [saved, setSaved] = useDraftState<{
		link: string | null;
		model?: string;
		compared?: string | null;
	} | null>("playground.models", null);
	// A link to a model wins over the models chosen before it.
	const link = useModelLink(search);
	const chosen: Partial<NonNullable<typeof saved>> =
		saved && (link === null || saved.link === link) ? saved : {};
	const find = (key?: string) => models.find((entry) => entry.key === key);
	const model = find(chosen.model) ?? initial;
	// A checkpoint is most useful next to the model it was trained from.
	const comparison =
		chosen.compared === null ? null : (find(chosen.compared) ?? baseOf(model));
	const [session, setSession] = useState<{
		prompt: string;
		results: PlaygroundResult[];
		pending: TestModel | null;
	}>();

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const asking = prompt.trim();
		if (!asking || !client || !model || session?.pending) return;
		const queue = [model, comparison].filter(
			(entry, index, all): entry is TestModel =>
				!!entry && all.findIndex((other) => other?.key === entry.key) === index,
		);
		const results: PlaygroundResult[] = [];
		for (const entry of queue) {
			setSession({ prompt: asking, results: [...results], pending: entry });
			try {
				const { text, cut } = await client.anvilRuns.playground.mutate({
					...entry.input,
					prompt: asking,
					...playgroundOptionsInput(options),
				});
				results.push({ model: entry, text, cut });
			} catch (failure) {
				results.push({ model: entry, error: errorMessage(failure) });
			}
		}
		setSession({ prompt: asking, results, pending: null });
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
							onSelect={(next) => setSaved({ link, model: next.key })}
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
							onClear={() => setSaved({ ...chosen, link, compared: null })}
							onSelect={(next) =>
								setSaved({ ...chosen, link, compared: next.key })
							}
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
					<PlaygroundOptions value={options} onChange={setOptions} />
					<div className="flex items-end gap-3">
						<Textarea
							id="playground-prompt"
							name="prompt"
							value={prompt}
							onChange={(event) => setPrompt(event.target.value)}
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
