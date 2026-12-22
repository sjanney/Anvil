import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { type ReactNode, useState } from "react";
import { LuCodeXml, LuPanelRight, LuTable2 } from "react-icons/lu";
import type { ChatCardChrome } from "../../types";

type View = "card" | "table" | "code";

/** The header, the footer and the other views that every card shares. */
export function ChatCardFrame({
	title,
	chrome,
	table,
	note,
	actions,
	children,
}: {
	title: string;
	chrome: ChatCardChrome;
	/** The same data as a table. */
	table?: ReactNode;
	note?: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
}) {
	const { t } = useLingui();
	const [view, setView] = useState<View>("card");
	const toggle = (next: View) => setView(view === next ? "card" : next);
	const views = [
		...(table
			? [
					{
						key: "table" as const,
						label: t({ message: "Show as table" }),
						Icon: LuTable2,
					},
				]
			: []),
		{
			key: "code" as const,
			label: t({ message: "Show what the agent wrote" }),
			Icon: LuCodeXml,
		},
	];
	return (
		<section
			aria-label={title}
			className="@container mb-2 min-w-0 rounded-xl border border-border bg-card font-sans text-sm"
		>
			<header className="flex min-h-10 items-center gap-1 border-border border-b py-1 pr-1.5 pl-3">
				<h3
					className="min-w-0 flex-1 truncate font-medium text-sm"
					title={title}
				>
					{title}
				</h3>
				{views.map(({ key, label, Icon }) => (
					<Button
						key={key}
						type="button"
						size="icon"
						variant="ghost"
						className={cn(
							"size-7 text-muted-foreground",
							view === key && "bg-fill-selected text-foreground",
						)}
						aria-label={label}
						aria-pressed={view === key}
						title={label}
						onClick={() => toggle(key)}
					>
						<Icon aria-hidden className="size-3.5" />
					</Button>
				))}
				{chrome.onPin && (
					<Button
						type="button"
						size="icon"
						variant="ghost"
						className="size-7 text-muted-foreground"
						aria-label={t({ message: "Open beside the chat" })}
						title={t({ message: "Open beside the chat" })}
						onClick={chrome.onPin}
					>
						<LuPanelRight aria-hidden className="size-3.5" />
					</Button>
				)}
			</header>
			{view === "code" ? (
				<pre className="cursor-text select-text overflow-x-auto whitespace-pre-wrap break-words px-3 py-2.5 font-mono text-xs leading-5">
					{chrome.source}
				</pre>
			) : view === "table" ? (
				<div className="overflow-x-auto px-3 py-2">{table}</div>
			) : (
				children
			)}
			{(note || actions) && (
				<footer className="flex flex-wrap items-center justify-end gap-1.5 border-border border-t py-1.5 pr-1.5 pl-3">
					<span className="mr-auto min-w-0 text-muted-foreground text-xs">
						{note}
					</span>
					{actions}
				</footer>
			)}
		</section>
	);
}
