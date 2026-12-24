import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { useEffect, useLayoutEffect, useRef } from "react";
import { AnvilMark } from "renderer/components/AnvilMark";
import { glideFrom } from "renderer/lib/smooth-motion";
import {
	type ChatLaunch,
	useChatLaunchStore,
} from "renderer/stores/chat-launch";
import {
	CHAT_COLUMN_CLASSNAME,
	CHAT_GUTTER_CLASSNAME,
} from "../../hooks/usePaneRegistry/components/ChatSession/constants";

const GLIDE_MS = 520;
const PAGE_FADE_MS = 120;
const REVEAL_MS = 160;
/** Past this, the real screen shows what it is waiting for. */
const LIMIT_MS = 10_000;

/** Covers the workspace while it opens, so a sent prompt moves from the New chat page into the chat. */
export function ChatLaunchTransition({ workspaceId }: { workspaceId: string }) {
	const launch = useChatLaunchStore((state) =>
		state.launch?.workspaceId === workspaceId ? state.launch : null,
	);
	return launch && <LaunchScene launch={launch} />;
}

function LaunchScene({ launch }: { launch: ChatLaunch }) {
	const { workspaceId, prompt, page, from, hasArrived } = launch;
	const rootRef = useRef<HTMLDivElement>(null);
	const pageRef = useRef<HTMLDivElement>(null);
	const composerRef = useRef<HTMLDivElement>(null);
	const textRef = useRef<HTMLDivElement>(null);
	const markRef = useRef<HTMLSpanElement>(null);
	const startedAt = useRef(0);

	useLayoutEffect(() => {
		startedAt.current = performance.now();
		pageRef.current?.replaceChildren(page);
		pageRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], {
			duration: PAGE_FADE_MS,
			fill: "forwards",
		});
		if (composerRef.current)
			glideFrom(composerRef.current, from.composer, {
				duration: GLIDE_MS,
				fit: "resize",
			});
		if (textRef.current)
			glideFrom(textRef.current, from.text, { duration: GLIDE_MS });
		if (markRef.current && from.mark)
			glideFrom(markRef.current, from.mark, {
				duration: GLIDE_MS,
				fit: "scale",
			});
	}, [page, from]);

	useEffect(() => {
		const { end } = useChatLaunchStore.getState();
		const elapsed = performance.now() - startedAt.current;
		const reveal = () => {
			const fade = rootRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], {
				duration: REVEAL_MS,
				fill: "forwards",
			});
			if (fade) fade.onfinish = () => end(workspaceId);
			else end(workspaceId);
		};
		const timer = setTimeout(
			reveal,
			Math.max((hasArrived ? GLIDE_MS : LIMIT_MS) - elapsed, 0),
		);
		return () => clearTimeout(timer);
	}, [hasArrived, workspaceId]);

	useEffect(
		() => () => useChatLaunchStore.getState().end(workspaceId),
		[workspaceId],
	);

	return (
		<div
			ref={rootRef}
			aria-hidden
			className="pointer-events-none absolute inset-0 z-50 flex flex-col overflow-hidden bg-background"
		>
			<div ref={pageRef} className="absolute inset-0" />
			<div className={cn(CHAT_GUTTER_CLASSNAME, "min-h-0 flex-1 pt-[33px]")}>
				<div className={cn(CHAT_COLUMN_CLASSNAME, "flex flex-col px-4 pt-5.5")}>
					<div
						ref={textRef}
						hidden={prompt.trim() === ""}
						className="ml-auto w-fit max-w-[min(100%,36rem)] whitespace-pre-wrap break-words rounded-[18px] bg-foreground/10 px-3 py-2 text-sm"
					>
						{prompt}
					</div>
					<div className="mt-5 flex items-center gap-2 text-muted-foreground text-sm">
						<span
							ref={markRef}
							className="block size-4 shrink-0 text-foreground"
						>
							<span className="block animate-pulse motion-reduce:animate-none">
								<AnvilMark className="size-full" />
							</span>
						</span>
						<span className="fade-in animate-in fill-mode-backwards delay-200 duration-300">
							<Trans>Starting…</Trans>
						</span>
					</div>
				</div>
			</div>
			<div className={cn(CHAT_GUTTER_CLASSNAME, "pt-1 pb-[21px]")}>
				<div className={CHAT_COLUMN_CLASSNAME}>
					<div
						ref={composerRef}
						className="h-[106px] rounded-2xl bg-card px-4 pt-3.5 text-muted-foreground/70 text-sm leading-[1.625] ring-1 ring-border"
					>
						<span className="fade-in block animate-in truncate fill-mode-backwards delay-200 duration-300">
							<Trans>Ask the agent, @mention files, run /commands</Trans>
						</span>
					</div>
				</div>
			</div>
		</div>
	);
}
