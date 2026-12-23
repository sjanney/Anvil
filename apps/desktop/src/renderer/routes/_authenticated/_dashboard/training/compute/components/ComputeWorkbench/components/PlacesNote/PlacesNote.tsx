import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import type { AnvilPlaces } from "../../../../../../hooks/useAnvilPlaces";

/** Says why the list has no other machines and no providers. */
export function PlacesNote({
	places: { support, error, refetch },
}: {
	places: Pick<AnvilPlaces, "support" | "error" | "refetch">;
}) {
	if (support === "loading" || (support === "ready" && !error)) return null;
	return (
		<div className="shrink-0 space-y-1.5 border-border border-t px-3.5 py-2.5 text-muted-foreground text-xs">
			<p role={error && support !== "old" ? "status" : undefined}>
				{support === "old" ? (
					<Trans>
						Update Anvil on this host to train on other machines and providers.
					</Trans>
				) : support === "unbuilt" ? (
					<Trans>This version of Anvil trains on this machine only.</Trans>
				) : (
					errorMessage(error)
				)}
			</p>
			{(support === "error" || support === "ready") && (
				<Button size="xs" variant="outline" onClick={refetch}>
					<Trans>Retry</Trans>
				</Button>
			)}
		</div>
	);
}
