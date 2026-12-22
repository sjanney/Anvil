import type { ReactNode } from "react";
import { TrainingPaneHeader } from "../../../components/TrainingPaneHeader";

export function ComputePane({
	back,
	title,
	actions,
	children,
}: {
	back?: ReactNode;
	title: ReactNode;
	actions?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
			<TrainingPaneHeader back={back} title={title} actions={actions} />
			<div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-10">
				<div className="flex max-w-4xl flex-col gap-6">{children}</div>
			</div>
		</div>
	);
}
