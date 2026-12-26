import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { cn } from "@superset/ui/utils";
import { type KeyboardEvent, useState } from "react";
import { useDraftState } from "../../../../../hooks/useDraftState";

export type RunNoteKey = "hypothesis" | "conclusion";

const MAX_NOTE_LENGTH = 4000;

/** Why the run exists and what it taught, for the person who reads it next month. */
export function RunNotes({
	runId,
	hypothesis,
	conclusion,
	isEnded,
	isSaving,
	onSave,
}: {
	runId: string;
	hypothesis: string | null;
	conclusion: string | null;
	isEnded: boolean;
	isSaving: boolean;
	onSave: (key: RunNoteKey, text: string) => Promise<unknown>;
}) {
	const { t } = useLingui();
	const [drafts, setDrafts] = useDraftState<
		Partial<Record<RunNoteKey, string>>
	>(`runNotes.${runId}`, {});
	// A draft that comes back with the page must not take the focus.
	const [opened, setOpened] = useState<RunNoteKey | null>(null);
	const setDraft = (key: RunNoteKey, text: string | undefined) =>
		setDrafts((all) => ({ ...all, [key]: text }));
	const save = async (key: RunNoteKey) => {
		const sent = drafts[key];
		if (sent === undefined) return;
		await onSave(key, sent.trim());
		setDrafts((all) =>
			all[key] === sent ? { ...all, [key]: undefined } : all,
		);
	};
	const handleKeyDown = (
		event: KeyboardEvent<HTMLTextAreaElement>,
		key: RunNoteKey,
	) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Escape") {
			event.stopPropagation();
			setDraft(key, undefined);
		} else if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault();
			void save(key).catch(() => {});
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
		<dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg border border-border/70 bg-[var(--anvil-surface)] px-3 py-2 text-[13px]">
			{notes.map(({ key, label, text, placeholder }) => (
				<div key={key} className="contents">
					<dt className="py-0.5 text-muted-foreground">{label}</dt>
					<dd className="min-w-0">
						{drafts[key] !== undefined ? (
							<div className="space-y-1.5">
								<Textarea
									autoFocus={opened === key}
									rows={2}
									maxLength={MAX_NOTE_LENGTH}
									aria-label={label}
									placeholder={placeholder}
									value={drafts[key]}
									onChange={(event) => setDraft(key, event.target.value)}
									onFocus={({ currentTarget }) => {
										const end = currentTarget.value.length;
										currentTarget.setSelectionRange(end, end);
									}}
									onKeyDown={(event) => handleKeyDown(event, key)}
									className="min-h-14 bg-background px-2 py-1.5 text-[13px] md:text-[13px]"
								/>
								<div className="flex gap-1.5">
									<Button
										size="xs"
										disabled={isSaving}
										onClick={() => void save(key).catch(() => {})}
									>
										<Trans>Save</Trans>
									</Button>
									<Button
										size="xs"
										variant="ghost"
										onClick={() => setDraft(key, undefined)}
									>
										<Trans>Cancel</Trans>
									</Button>
								</div>
							</div>
						) : (
							<button
								type="button"
								onClick={() => {
									setOpened(key);
									setDraft(key, text ?? "");
								}}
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
