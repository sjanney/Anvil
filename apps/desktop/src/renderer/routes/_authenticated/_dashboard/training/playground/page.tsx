import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Label } from "@superset/ui/label";
import { Textarea } from "@superset/ui/textarea";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type FormEvent, type KeyboardEvent, useEffect, useRef } from "react";
import { LuArrowRight, LuRotateCcw, LuSend } from "react-icons/lu";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { ModelPicker } from "../components/ModelPicker";
import { TestPane } from "../components/TestPane";
import { useDraftState } from "../hooks/useDraftState";
import { useModelLink } from "../hooks/useModelLink";
import { type TestModel, useTestModels } from "../hooks/useTestModels";
import {
	NO_PLAYGROUND_OPTIONS,
	PlaygroundOptions,
	playgroundOptionsInput,
} from "./components/PlaygroundOptions";
import { PlaygroundResults } from "./components/PlaygroundResults";
import { useConversation } from "./hooks/useConversation";

/** Live text follows only when the reader is this close to the end. */
const END_SLACK = 24;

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
	const { turns, pending, live, continues, send, startOver } = useConversation(
		[model, comparison].filter(
			(entry, index, all): entry is TestModel =>
				!!entry && all.findIndex((other) => other?.key === entry.key) === index,
		),
	);
	const answers = useRef<HTMLElement>(null);
	const isAtEnd = useRef(true);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new question always comes into view.
	useEffect(() => {
		isAtEnd.current = true;
	}, [turns.length]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: new text moves the end.
	useEffect(() => {
		const view = answers.current;
		if (view && isAtEnd.current) view.scrollTop = view.scrollHeight;
	}, [turns, pending, live]);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const asking = prompt.trim();
		if (!asking || !client || !model || pending) return;
		const isAnswered = await send(asking, async (entry, question, onText) => {
			const parts = await client.anvilRuns.playgroundStream.mutate({
				...entry.input,
				...question,
				...playgroundOptionsInput(options),
			});
			for await (const part of parts) {
				if (part.type === "answer") return part.answer;
				onText(part.text);
			}
			throw new Error(t`The host service is not running`);
		});
		// Keep a question that failed, and one that was typed meanwhile.
		if (isAnswered)
			setPrompt((now: string) => (now.trim() === asking ? "" : now));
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
		<TestPane
			title={t`Playground`}
			actions={
				<>
					{turns.length > 0 && (
						<Button
							variant="outline"
							size="xs"
							disabled={!!pending}
							onClick={startOver}
						>
							<LuRotateCcw aria-hidden />
							<Trans>Start over</Trans>
						</Button>
					)}
					<Button asChild variant="ghost" size="xs">
						<Link to="/training/models">
							<Trans>Browse models</Trans>
							<LuArrowRight aria-hidden />
						</Link>
					</Button>
				</>
			}
		>
			<form
				onSubmit={(event) => void submit(event)}
				className="@container flex min-h-0 min-w-0 flex-1 flex-col"
			>
				<div className="grid shrink-0 gap-x-4 gap-y-2 border-border border-b px-4 py-2 @min-[620px]:grid-cols-2">
					<div className="flex min-w-0 items-center gap-2">
						<Label
							htmlFor="playground-model"
							className="shrink-0 font-normal text-muted-foreground text-xs"
						>
							<Trans>Model</Trans>
						</Label>
						<ModelPicker
							id="playground-model"
							models={models}
							value={model}
							onSelect={(next) => setSaved({ link, model: next.key })}
						/>
					</div>
					<div className="flex min-w-0 items-center gap-2">
						<Label
							htmlFor="playground-comparison"
							className="shrink-0 font-normal text-muted-foreground text-xs"
						>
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
				<section
					ref={answers}
					onScroll={({ currentTarget: at }) => {
						isAtEnd.current =
							at.scrollHeight - at.scrollTop - at.clientHeight < END_SLACK;
					}}
					className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-4 py-3"
				>
					{turns.length > 0 ? (
						<div className="space-y-5">
							{turns.map((turn, index) => {
								const isNewest = index === turns.length - 1;
								return (
									<div
										// biome-ignore lint/suspicious/noArrayIndexKey: turns are only added at the end.
										key={index}
									>
										<PlaygroundResults
											{...turn}
											pending={isNewest ? pending : null}
											live={live}
										/>
									</div>
								);
							})}
						</div>
					) : (
						<p className="m-auto max-w-sm text-center text-[13px] text-muted-foreground">
							{!isLoading && models.length === 0 ? (
								<Trans>
									Download a model or finish a training run, then try it here.
								</Trans>
							) : (
								<Trans>Write a prompt to see how the models answer.</Trans>
							)}
						</p>
					)}
				</section>
				<div className="shrink-0 border-border border-t px-4 py-3">
					<PlaygroundOptions value={options} onChange={setOptions} />
					<div className="flex items-end gap-2">
						<Textarea
							id="playground-prompt"
							name="prompt"
							value={prompt}
							onChange={(event) => setPrompt(event.target.value)}
							aria-label={t`Prompt`}
							className="max-h-60 min-h-14 min-w-40 flex-1 resize-y rounded-lg bg-background text-[13px] md:text-[13px]"
							required
							maxLength={4096}
							rows={2}
							onKeyDown={submitOnEnter}
							placeholder={
								continues
									? t`Ask a follow-up question`
									: t`What should the models answer?`
							}
						/>
						<Button
							type="submit"
							size="sm"
							disabled={!client || !model || !!pending}
						>
							<LuSend aria-hidden className="size-3.5" />
							{pending ? <Trans>Running</Trans> : <Trans>Generate</Trans>}
						</Button>
					</div>
				</div>
			</form>
		</TestPane>
	);
}
