import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { useLayoutEffect, useRef, useState } from "react";
import { LuArrowDown } from "react-icons/lu";
import { OutputTools } from "./components/OutputTools";
import { splitMatches } from "./utils/splitMatches";

/** How close to the end still counts as reading the end. */
const END_SLACK = 8;

interface RunOutputProps {
	logTail: string;
	logTruncated: boolean;
	/** Takes all the height that its parent has, and adds search, copy and download. */
	fill?: boolean;
	fileName?: string;
	/** The line that says why the run failed. */
	errorLine?: string | null;
}

export function RunOutput({
	logTail,
	logTruncated,
	fill,
	fileName = "output.log",
	errorLine,
}: RunOutputProps) {
	const ref = useRef<HTMLPreElement>(null);
	const [isAtEnd, setAtEnd] = useState(true);
	const [shown, setShown] = useState(logTail);
	const [query, setQuery] = useState("");
	const [wanted, setWanted] = useState(0);
	const mark = useRef<HTMLElement>(null);
	const parts = splitMatches(shown, query);
	const matchCount = (parts.length - 1) / 2;
	const current = Math.min(wanted, matchCount - 1);
	// A long log drops its oldest lines. Away from the end, that would move the text.
	if (shown !== logTail && (isAtEnd || logTail.startsWith(shown)))
		setShown(logTail);
	useLayoutEffect(() => {
		const log = ref.current;
		if (log && isAtEnd && shown) log.scrollTop = log.scrollHeight;
	}, [shown, isAtEnd]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: only another match may move the text, not new output.
	useLayoutEffect(() => {
		const log = ref.current;
		if (log && mark.current)
			log.scrollTop =
				mark.current.offsetTop - log.offsetTop - log.clientHeight / 2;
	}, [query, current]);
	const search = (text: string, match = 0) => {
		setQuery(text);
		setWanted(match);
	};
	if (!logTail.trim()) {
		return (
			<p className="rounded-lg border border-border/70 bg-[var(--anvil-surface)] px-3 py-2.5 text-[13px] text-muted-foreground">
				<Trans>The run has not printed anything yet.</Trans>
			</p>
		);
	}
	return (
		<div className={cn("flex flex-col gap-2", fill && "h-full min-h-0")}>
			{fill && (
				<OutputTools
					log={logTail}
					fileName={fileName}
					query={query}
					current={current}
					matchCount={matchCount}
					onSearch={search}
					onMove={setWanted}
					onShowError={
						errorLine
							? () => search(errorLine, Number.POSITIVE_INFINITY)
							: undefined
					}
				/>
			)}
			{logTruncated && (
				<p className="text-muted-foreground text-xs">
					<Trans>Only the latest output is kept.</Trans>
				</p>
			)}
			<div className={cn("relative flex flex-col", fill && "min-h-0 flex-1")}>
				<pre
					ref={ref}
					onScroll={({ currentTarget: log }) =>
						setAtEnd(
							log.scrollHeight - log.scrollTop - log.clientHeight < END_SLACK,
						)
					}
					className={cn(
						"cursor-text select-text overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border/70 bg-[var(--anvil-surface)] px-3.5 py-3 font-mono text-xs leading-5",
						fill ? "min-h-0 flex-1" : "max-h-[420px]",
					)}
				>
					{parts.map((part, index) => {
						if (index % 2 === 0) return part;
						const isCurrent = (index - 1) / 2 === current;
						return (
							<mark
								// biome-ignore lint/suspicious/noArrayIndexKey: a match is its place in the text.
								key={index}
								ref={isCurrent ? mark : undefined}
								aria-current={isCurrent || undefined}
								className={cn(
									"rounded-sm text-inherit",
									isCurrent ? "bg-(--highlight-active)" : "bg-highlight-match",
								)}
							>
								{part}
							</mark>
						);
					})}
				</pre>
				{!isAtEnd && (
					<Button
						variant="outline"
						size="xs"
						className="absolute right-3 bottom-2 bg-background dark:bg-background"
						onClick={() => {
							setShown(logTail);
							setAtEnd(true);
						}}
					>
						<LuArrowDown aria-hidden />
						<Trans>Jump to latest</Trans>
					</Button>
				)}
			</div>
		</div>
	);
}
