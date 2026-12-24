import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";

/** Says that what is on screen is old. */
export function RetryNote({ className }: { className?: string }) {
	return (
		<output
			className={cn("block shrink-0 text-muted-foreground text-xs", className)}
		>
			<Trans>Could not refresh. Trying again.</Trans>
		</output>
	);
}
