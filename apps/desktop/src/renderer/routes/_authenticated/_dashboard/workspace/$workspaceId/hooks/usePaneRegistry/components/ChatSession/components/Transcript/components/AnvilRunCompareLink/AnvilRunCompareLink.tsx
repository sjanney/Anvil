import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { useNavigate } from "@tanstack/react-router";
import { LuColumns2 } from "react-icons/lu";
import { useRunHistory } from "renderer/routes/_authenticated/_dashboard/training/hooks/useRunHistory";

export function AnvilRunCompareLink({ runIds }: { runIds: readonly string[] }) {
	const navigate = useNavigate();
	const finished = new Set(
		useRunHistory()
			.filter(({ status }) => status === "succeeded")
			.map(({ id }) => id),
	);
	const compared = runIds.filter((id) => finished.has(id));
	const count = compared.length;
	if (count < 2) return null;
	return (
		<Button
			size="sm"
			variant="ghost"
			className="self-start text-muted-foreground"
			onClick={() =>
				void navigate({
					to: "/training/compare",
					search: { runs: compared.join(",") },
				})
			}
		>
			<LuColumns2 aria-hidden className="size-3.5" />
			<Trans>Compare these {count} runs</Trans>
		</Button>
	);
}
