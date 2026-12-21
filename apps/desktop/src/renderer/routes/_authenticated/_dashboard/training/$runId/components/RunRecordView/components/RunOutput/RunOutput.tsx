import { Trans } from "@lingui/react/macro";
import { useEffect, useRef } from "react";

interface RunOutputProps {
	logTail: string;
	logTruncated: boolean;
}

export function RunOutput({ logTail, logTruncated }: RunOutputProps) {
	const ref = useRef<HTMLPreElement>(null);
	useEffect(() => {
		const element = ref.current;
		if (element && logTail) element.scrollTop = element.scrollHeight;
	}, [logTail]);
	if (!logTail.trim()) {
		return (
			<p className="text-muted-foreground text-sm">
				<Trans>The run has not printed anything yet.</Trans>
			</p>
		);
	}
	return (
		<div className="flex flex-col gap-2">
			{logTruncated && (
				<p className="text-muted-foreground text-xs">
					<Trans>Only the latest output is kept.</Trans>
				</p>
			)}
			<pre
				ref={ref}
				className="max-h-[420px] cursor-text select-text overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 px-3.5 py-3 font-mono text-xs leading-5"
			>
				{logTail}
			</pre>
		</div>
	);
}
