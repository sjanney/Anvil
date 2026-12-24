import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { type FormEvent, type KeyboardEvent, useState } from "react";
import { LuArrowUp } from "react-icons/lu";

export interface AgentSuggestion {
	label: string;
	onSelect: () => void;
}

/** The first message to an agent about the open run. */
export function AgentStart({
	suggestions,
	isBusy,
	onAsk,
}: {
	suggestions: AgentSuggestion[];
	/** The question stays in the box until a chat can start. */
	isBusy: boolean;
	onAsk: (question: string) => void;
}) {
	const { t } = useLingui();
	const [question, setQuestion] = useState("");
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (question.trim() && !isBusy) onAsk(question.trim());
	};
	const submitOnEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (
			event.key !== "Enter" ||
			event.shiftKey ||
			event.nativeEvent.isComposing
		)
			return;
		event.preventDefault();
		event.currentTarget.form?.requestSubmit();
	};
	return (
		<>
			<p className="flex-1 px-4 py-4 text-[13px] text-muted-foreground">
				<Trans>
					The agent can read the results, the output and the checkpoints here.
				</Trans>
			</p>
			{suggestions.length > 0 && (
				<div className="flex flex-wrap gap-1.5 px-3 pb-2.5">
					{suggestions.map(({ label, onSelect }) => (
						<Button
							key={label}
							variant="outline"
							size="xs"
							className="h-auto min-h-7 whitespace-normal text-left font-normal"
							disabled={isBusy}
							onClick={onSelect}
						>
							{label}
						</Button>
					))}
				</div>
			)}
			<form
				onSubmit={submit}
				className="mx-3 mb-3 rounded-xl border border-input bg-card p-2 focus-within:border-ring"
			>
				<Textarea
					value={question}
					onChange={(event) => setQuestion(event.target.value)}
					onKeyDown={submitOnEnter}
					rows={2}
					maxLength={8000}
					placeholder={t`Ask the agent`}
					aria-label={t`Ask the agent`}
					className="min-h-12 resize-none border-0 bg-transparent px-1.5 py-1 text-[13px] shadow-none focus-visible:ring-0 md:text-[13px] dark:bg-transparent"
				/>
				<div className="flex justify-end">
					<Button
						type="submit"
						size="icon-xs"
						aria-label={t`Send`}
						disabled={isBusy || !question.trim()}
					>
						<LuArrowUp aria-hidden className="size-4" />
					</Button>
				</div>
			</form>
		</>
	);
}
