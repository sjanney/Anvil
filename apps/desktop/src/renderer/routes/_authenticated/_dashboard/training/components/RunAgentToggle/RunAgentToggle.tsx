import { useLingui } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { LuPanelRight } from "react-icons/lu";
import { useRunAgent } from "../../providers/RunAgentProvider";

/** Opens the agent beside the page. The open pane has its own button to close it. */
export function RunAgentToggle() {
	const { t } = useLingui();
	const { pane } = useRunAgent();
	if (!pane || pane.isOpen) return null;
	return (
		<Button
			variant="ghost"
			size="icon-xs"
			aria-label={t`Show the agent`}
			className="text-muted-foreground"
			onClick={() => pane.setOpen(true)}
		>
			<LuPanelRight aria-hidden className="size-4" />
		</Button>
	);
}
