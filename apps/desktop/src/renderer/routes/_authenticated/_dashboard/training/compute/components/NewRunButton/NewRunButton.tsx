import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import { LuPlus } from "react-icons/lu";

export function NewRunButton() {
	return (
		<Button asChild size="xs">
			<Link to="/training" search={{ newRun: true }}>
				<LuPlus aria-hidden />
				<Trans>New run</Trans>
			</Link>
		</Button>
	);
}
