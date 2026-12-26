import { Plural, Trans } from "@lingui/react/macro";
import { LuPackage } from "react-icons/lu";
import { ModelIcon } from "../../../../components/ModelIcon";
import type { TestModel } from "../../../hooks/useTestModels";

export interface PlaygroundResult {
	model: TestModel;
	text?: string;
	/** The answer reached the length limit. */
	cut?: boolean;
	/** Earlier questions that did not fit in the context of the model. */
	leftOut?: number;
	error?: string;
}

export function PlaygroundResults({
	prompt,
	results,
	pending,
	live,
}: {
	prompt: string;
	results: PlaygroundResult[];
	/** The model that is answering now. */
	pending: TestModel | null;
	/** What that model wrote so far. */
	live?: string;
}) {
	const cards = [
		...results,
		...(pending ? [{ model: pending, text: live || undefined }] : []),
	];
	return (
		<div className="space-y-2">
			<p className="line-clamp-3 select-text whitespace-pre-wrap break-words text-[13px] text-muted-foreground">
				{prompt}
			</p>
			<div className="grid gap-2 @min-[620px]:grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))]">
				{cards.map(({ model, text, cut, leftOut, error }: PlaygroundResult) => (
					<section
						key={model.key}
						className="min-w-0 rounded-lg border border-border/70 bg-[var(--anvil-surface)]"
					>
						<div className="flex min-w-0 items-center gap-2 border-border border-b px-3 py-1.5">
							{model.kind === "checkpoint" ? (
								<LuPackage
									aria-hidden
									className="size-4 shrink-0 text-[var(--anvil-ink-blue)]"
								/>
							) : (
								<ModelIcon id={model.name} className="size-4 shrink-0" />
							)}
							<h3 className="min-w-0 truncate font-medium text-[13px]">
								{model.name}
							</h3>
							{model.checkpoint && (
								<span className="ml-auto shrink-0 text-muted-foreground text-xs">
									{model.checkpoint}
								</span>
							)}
						</div>
						{error !== undefined ? (
							<p
								role="alert"
								className="select-text break-words px-3 py-2.5 text-[13px] text-destructive"
							>
								{error}
							</p>
						) : text !== undefined ? (
							<p className="select-text whitespace-pre-wrap break-words px-3 py-2.5 text-[13px] leading-relaxed">
								{text || (
									<span className="text-muted-foreground">
										<Trans>The model gave an empty answer.</Trans>
									</span>
								)}
								{cut && (
									<span className="mt-2 block text-muted-foreground text-xs">
										<Trans>The answer stopped at the length limit.</Trans>
									</span>
								)}
								{!!leftOut && (
									<span className="mt-2 block text-muted-foreground text-xs">
										<Plural
											value={leftOut}
											one="The model did not see the oldest question. The conversation is too long for it."
											other="The model did not see the # oldest questions. The conversation is too long for it."
										/>
									</span>
								)}
							</p>
						) : (
							<output className="block px-3 py-2.5 text-[13px] text-muted-foreground">
								<Trans>Loading the model and generating…</Trans>
							</output>
						)}
					</section>
				))}
			</div>
		</div>
	);
}
