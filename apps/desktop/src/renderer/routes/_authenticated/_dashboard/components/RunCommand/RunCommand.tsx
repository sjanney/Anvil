import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Fragment, useState } from "react";
import { shortCommand } from "../../utils/shortCommand";

/** A command line, with any script that it carries behind a button. */
export function RunCommand({
	command,
	args,
}: {
	command: string;
	args: readonly string[];
}) {
	const [showsScript, setShowsScript] = useState(false);
	const short = shortCommand({ command, args });
	return (
		<>
			<span className="min-w-0 select-text font-mono text-xs [overflow-wrap:anywhere]">
				{short.text.split(" ").map((part, index) => (
					// Without this, a line can end inside `--config`.
					<Fragment key={`${index}-${part}`}>
						{index > 0 && " "}
						<span className="inline-block max-w-full">{part}</span>
					</Fragment>
				))}
			</span>
			{short.isShortened && (
				<Button
					type="button"
					variant="link"
					size="xs"
					aria-expanded={showsScript}
					className="block h-auto px-0 py-0.5"
					onClick={() => setShowsScript(!showsScript)}
				>
					{showsScript ? (
						<Trans>Hide full script</Trans>
					) : (
						<Trans>Show full script</Trans>
					)}
				</Button>
			)}
			{showsScript && (
				<pre className="max-h-80 select-text overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/30 p-2 font-mono text-xs">
					{[command, ...args].join("\n")}
				</pre>
			)}
		</>
	);
}
