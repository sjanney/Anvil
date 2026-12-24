import { Trans } from "@lingui/react/macro";
import {
	type KeyboardEvent,
	type ReactNode,
	useLayoutEffect,
	useRef,
} from "react";
import { AnvilMark } from "renderer/components/AnvilMark";
import { enterTogether, glideFrom } from "renderer/lib/smooth-motion";
import { recentChatComposer } from "renderer/stores/chat-launch";

const RETURN_MS = 480;

/** Every row that the arrow keys can reach from the composer. */
const ROWS = "[data-start-row]";

export function StartPage({
	above,
	notice,
	composer,
	context,
	contextEnd,
	isPromptEmpty,
	onFocusComposer,
	children,
}: {
	above?: ReactNode;
	/** A strip that sits behind the top edge of the composer. */
	notice?: ReactNode;
	composer: ReactNode;
	context: ReactNode;
	contextEnd: ReactNode;
	isPromptEmpty: boolean;
	onFocusComposer: () => void;
	children?: ReactNode;
}) {
	const composerRef = useRef<HTMLDivElement>(null);
	const listsRef = useRef<HTMLDivElement>(null);

	// The heading fades with the page: Chromium can leave a moved title unpainted.
	useLayoutEffect(() => {
		const composer = composerRef.current;
		const lists = listsRef.current;
		if (!composer || !lists) return;
		const from = recentChatComposer(performance.now());
		if (!from) return enterTogether([composer, lists]);
		glideFrom(composer, from, { duration: RETURN_MS, fit: "resize" });
		// The composer passes over this place first.
		enterTogether([lists], RETURN_MS / 2);
	}, []);

	const enterLists = (event: KeyboardEvent) => {
		if (event.key !== "ArrowDown" || event.defaultPrevented || !isPromptEmpty)
			return;
		const first = listsRef.current?.querySelector<HTMLElement>(ROWS);
		if (!first) return;
		event.preventDefault();
		first.focus();
	};
	const moveInLists = (event: KeyboardEvent) => {
		if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
		const rows = [
			...(listsRef.current?.querySelectorAll<HTMLElement>(ROWS) ?? []),
		];
		const at = rows.indexOf(document.activeElement as HTMLElement);
		if (at === -1) return;
		event.preventDefault();
		if (event.key === "ArrowUp" && at === 0) onFocusComposer();
		else rows[at + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
	};

	return (
		<div
			data-start-scroll
			className="min-h-0 w-full flex-1 overflow-y-auto [container-type:size]"
		>
			<div className="@container mx-auto w-[min(45rem,100%-2.5rem)] pt-[max(3rem,calc(50cqh-14.5rem))] pb-8">
				<div className="mb-4.5 flex items-center gap-3 pl-0.5">
					<span data-start-mark className="block size-7.5 shrink-0">
						<AnvilMark className="size-full" />
					</span>
					<h1 className="text-balance font-medium text-[23px] leading-tight tracking-tight">
						<Trans>What do you want to train?</Trans>
					</h1>
				</div>
				{above}
				{/* biome-ignore lint/a11y/noStaticElementInteractions: the arrow key only adds a shortcut to the lists below */}
				<div
					ref={composerRef}
					className="relative z-10 min-w-0"
					onKeyDown={enterLists}
				>
					{notice}
					<div
						data-start-composer
						className="relative z-10 [--prompt-input-max-height:32vh] [&_.prompt-input-editor]:min-h-12"
					>
						{composer}
					</div>
					<div
						data-start-context
						className="-mt-4 flex flex-wrap items-center justify-between gap-x-2 rounded-b-2xl border border-border border-t-0 bg-foreground/[0.025] px-1.5 pt-5 pb-1"
					>
						<div className="flex min-w-0 flex-wrap items-center gap-0.5">
							{context}
						</div>
						{contextEnd}
					</div>
				</div>
				{/* biome-ignore lint/a11y/noStaticElementInteractions: the arrow keys move between the buttons and links inside */}
				<div ref={listsRef} className="mt-6.5" onKeyDown={moveInLists}>
					{children}
				</div>
			</div>
		</div>
	);
}
