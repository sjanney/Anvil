import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Skeleton } from "@superset/ui/skeleton";
import { cn } from "@superset/ui/utils";
import type { KeyboardEvent, ReactNode } from "react";
import { OPEN_ROW } from "../../constants";

const STEP: Record<string, number> = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 };

export interface CatalogEntry {
	id: string;
	name: string;
	icon: ReactNode;
	/** A quiet word after the name. */
	note?: ReactNode;
	subtitle?: ReactNode;
	detail?: ReactNode;
	mark?: ReactNode;
	/** Set for a row that opens another page, so the arrow keys only move over it. */
	runId?: string;
	/** Set for a row that does something, so the arrow keys only move over it. */
	isAction?: boolean;
}

export interface CatalogSection {
	key: string;
	title?: ReactNode;
	entries: CatalogEntry[];
}

export function CatalogList({
	sections,
	openId,
	isLoading,
	isStale = false,
	error,
	empty,
	onOpen,
	onRetry,
}: {
	sections: CatalogSection[];
	openId: string | null;
	isLoading: boolean;
	/** The rows belong to the search before this one. */
	isStale?: boolean;
	error?: unknown;
	empty: ReactNode;
	onOpen: (entry: CatalogEntry) => void;
	onRetry?: () => void;
}) {
	const shown = sections.filter(({ entries }) => entries.length > 0);
	const hasMarks = shown.some(({ entries }) =>
		entries.some(({ mark }) => mark),
	);

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		const step = STEP[event.key];
		if (!step || event.metaKey || event.ctrlKey || event.altKey) return;
		const rows = [
			...event.currentTarget.querySelectorAll<HTMLElement>("[data-entry]"),
		];
		const next = rows[rows.indexOf(event.target as HTMLElement) + step];
		if (!next || !rows.includes(event.target as HTMLElement)) return;
		event.preventDefault();
		next.focus();
		if (next.dataset.entry === "pane") next.click();
	};

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: the arrow keys move between the buttons inside
		<div
			onKeyDown={handleKeyDown}
			aria-busy={isLoading || isStale}
			className={cn(
				"min-h-0 flex-1 space-y-2 overflow-y-auto py-2 transition-opacity",
				isStale && "opacity-60",
			)}
		>
			{shown.map(({ key, title, entries }) => (
				<section key={key}>
					{title && (
						<h3 className="flex h-7 items-center px-3.5 text-muted-foreground text-xs">
							{title}
						</h3>
					)}
					<ul>
						{entries.map((entry) => {
							const isPage = !!entry.runId || !!entry.isAction;
							const isOpen = !isPage && entry.id === openId;
							return (
								<li key={entry.id} className="px-1.5">
									<button
										type="button"
										data-entry={isPage ? "page" : "pane"}
										aria-current={isOpen ? "page" : undefined}
										title={isPage ? entry.name : entry.id}
										onClick={() => onOpen(entry)}
										className={cn(
											"relative grid min-h-8 w-full grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] outline-none hover:bg-fill-hover focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset",
											hasMarks && "grid-cols-[1.25rem_minmax(0,1fr)_auto_1rem]",
											isOpen && OPEN_ROW,
										)}
									>
										{entry.icon}
										<span className="min-w-0">
											<span className="flex min-w-0 items-baseline gap-1.5">
												<span
													className={cn(
														"truncate",
														!isOpen && "text-foreground/85",
													)}
												>
													{entry.name}
												</span>
												{entry.note && (
													<span className="shrink-0 text-muted-foreground text-xs">
														{entry.note}
													</span>
												)}
											</span>
											{entry.subtitle && (
												<span className="block truncate text-muted-foreground text-xs">
													{entry.subtitle}
												</span>
											)}
										</span>
										<span className="text-muted-foreground tabular-nums">
											{entry.detail}
										</span>
										{hasMarks && (
											<span className="grid size-4 place-items-center">
												{entry.mark}
											</span>
										)}
									</button>
								</li>
							);
						})}
					</ul>
				</section>
			))}
			{isLoading ? (
				<div className="space-y-1.5 px-3.5 py-1">
					<span className="sr-only">
						<Trans>Loading</Trans>
					</span>
					{["a", "b", "c", "d", "e"].map((key) => (
						<Skeleton key={key} className="h-6 w-full" />
					))}
				</div>
			) : error ? (
				<div className="space-y-2 px-3.5 py-2 text-[13px]">
					<p role="alert" className="text-muted-foreground">
						{errorMessage(error)}
					</p>
					{onRetry && (
						<Button size="xs" variant="outline" onClick={onRetry}>
							<Trans>Retry</Trans>
						</Button>
					)}
				</div>
			) : (
				shown.length === 0 && (
					<p className="px-3.5 py-6 text-center text-[13px] text-muted-foreground">
						{empty}
					</p>
				)
			)}
		</div>
	);
}
