import type { ReactNode } from "react";
import { PageHeader } from "../../../components/PageHeader";
import { TrainingNavigation } from "../TrainingNavigation";

export function TrainingWorkspace({ children }: { children: ReactNode }) {
	return (
		<div className="@container flex min-h-0 w-full flex-1 flex-col">
			<PageHeader
				className="border-border border-b bg-background"
				contentClassName="anvil-page"
				start={<TrainingNavigation />}
			/>
			<main className="min-h-0 flex-1 overflow-auto">
				<div className="anvil-page flex min-h-full min-w-0 flex-col gap-5 py-5 sm:py-6">
					{children}
				</div>
			</main>
		</div>
	);
}
