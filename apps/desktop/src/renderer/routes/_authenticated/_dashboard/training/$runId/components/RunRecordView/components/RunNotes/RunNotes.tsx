import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { cn } from "@superset/ui/utils";
import { type KeyboardEvent, useState } from "react";

export type RunNoteKey = "hypothesis" | "conclusion";

const MAX_NOTE_LENGTH = 4000;

/** Why the run exists and what it taught, for the person who reads it next month. */
export function RunNotes({
	hypothesis,
	conclusion,
	isEnded,
	isSaving,
	onSave,
}: {
	hypothesis: string | null;
	conclusion: string | null;
	isEnded: boolean;
	isSaving: boolean;
	onSave: (key: RunNoteKey, text: string) => Promise<unknown>;
}) {
	const { t } = useLingui();
	const [draft, setDraft] = useState<{ key: RunNoteKey; text: string } | null>(
		null,
	);
	const save = async () => {
		if (!draft) return;
		await onSave(draft.key, draft.text.trim());
		setDraft(null);
	};
	const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Escape") {
			event.stopPropagation();
			setDraft(null);
		} else if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault();
			void save().catch(() => {});
		}
	};
	const notes = [
		{
			key: "hypothesis" as const,
			label: t({ message: "Why", context: "reason for a training run" }),
			text: hypothesis,
			placeholder: t`What do you expect this run to show?`,
		},
		{
			key: "conclusion" as const,
			label: t({ message: "Learned", context: "result of a training run" }),
			text: conclusion,
			placeholder: t`What did this run show?`,
		},
	].filter(({ key, text }) => key !== "conclusion" || isEnded || text);
	return (
		<dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg bg-fill-hover px-3.5 py-2.5 text-[13px]">
			{notes.map(({ key, label, text, placeholder }) => (
				<div key={key} className="contents">
					<dt className="py-0.5 text-muted-foreground">{label}</dt>
					<dd className="min-w-0">
						{draft?.key === key ? (
							<div className="space-y-1.5">
								<Textarea
									autoFocus
									rows={2}
									maxLength={MAX_NOTE_LENGTH}
									aria-label={label}
									placeholder={placeholder}
									value={draft.text}
									onChange={(event) =>
										setDraft({ key, text: event.target.value })
									}
									onFocus={({ currentTarget }) => {
										const end = currentTarget.value.length;
										currentTarget.setSelectionRange(end, end);
									}}
									onKeyDown={handleKeyDown}
									className="min-h-14 bg-background px-2 py-1.5 text-[13px] md:text-[13px]"
								/>
								<div className="flex gap-1.5">
									<Button
										size="xs"
										disabled={isSaving}
										onClick={() => void save().catch(() => {})}
									>
										<Trans>Save</Trans>
									</Button>
									<Button
										size="xs"
										variant="ghost"
										onClick={() => setDraft(null)}
									>
										<Trans>Cancel</Trans>
									</Button>
								</div>
							</div>
						) : (
							<button
								type="button"
								onClick={() => setDraft({ key, text: text ?? "" })}
								className={cn(
									"w-full whitespace-pre-wrap break-words rounded-sm py-0.5 text-left hover:underline hover:decoration-border hover:underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
									!text && "text-muted-foreground",
								)}
							>
								{text || placeholder}
							</button>
						)}
					</dd>
				</div>
			))}
		</dl>
	);
}
