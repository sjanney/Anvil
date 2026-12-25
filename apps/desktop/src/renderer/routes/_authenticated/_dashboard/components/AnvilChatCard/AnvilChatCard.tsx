import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { type ReactNode, useId, useState } from "react";
import { LuCheck } from "react-icons/lu";

/**
 * The frame of an interactive card in a chat. A choice goes to the composer,
 * and the person sends it. The card then folds to one line.
 */
export function AnvilChatCard({
	title,
	subject,
	choice,
	note,
	children,
	onChoose,
	onAsk,
}: {
	title: ReactNode;
	/** What the card is about, such as a model. */
	subject?: string;
	/** The current choice in words. It is on the button and on the folded line. */
	choice: ReactNode;
	/** What the numbers do not say. */
	note?: ReactNode;
	children: ReactNode;
	/** Absent where the chat cannot take a prompt. */
	onChoose?: () => void;
	onAsk?: () => void;
}) {
	const [folded, setFolded] = useState(false);
	const titleId = useId();
	if (folded)
		return (
			<button
				type="button"
				aria-expanded={false}
				onClick={() => setFolded(false)}
				className="flex w-full min-w-0 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-left text-sm outline-none hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-ring/50"
			>
				<LuCheck aria-hidden className="size-3.5 shrink-0" />
				<span className="shrink-0">{choice}</span>
				<span className="min-w-0 truncate text-muted-foreground">
					{subject}
				</span>
			</button>
		);
	return (
		<section
			aria-labelledby={titleId}
			className="@container flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4"
		>
			<header className="min-w-0 space-y-0.5">
				<h3 id={titleId} className="font-medium text-sm">
					{title}
				</h3>
				{subject && (
					<p className="truncate text-muted-foreground text-xs" title={subject}>
						{subject}
					</p>
				)}
			</header>
			{children}
			{note && <p className="text-muted-foreground text-xs">{note}</p>}
			{(onChoose || onAsk) && (
				<footer className="flex flex-wrap items-center justify-end gap-1">
					{onAsk && (
						<Button size="sm" variant="ghost" onClick={onAsk}>
							<Trans>Ask about this</Trans>
						</Button>
					)}
					{onChoose && (
						<Button
							size="sm"
							onClick={() => {
								onChoose();
								setFolded(true);
							}}
						>
							{choice}
						</Button>
					)}
				</footer>
			)}
		</section>
	);
}
