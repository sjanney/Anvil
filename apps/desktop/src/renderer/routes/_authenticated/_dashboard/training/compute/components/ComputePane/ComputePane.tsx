import type { ReactNode } from "react";
import { PaneBody } from "../../../components/PaneBody";
import { TrainingPaneHeader } from "../../../components/TrainingPaneHeader";

export function ComputePane({
	back,
	title,
	actions,
	aside,
	children,
}: {
	back?: ReactNode;
	title: ReactNode;
	actions?: ReactNode;
	/** Goes beside the rest when there is room. */
	aside?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
			<TrainingPaneHeader back={back} title={title} actions={actions} />
			<PaneBody aside={aside}>{children}</PaneBody>
		</div>
	);
}
