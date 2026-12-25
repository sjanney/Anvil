import type { ReactNode } from "react";
import { PageHeader } from "../../../components/PageHeader";

export function TrainingWorkspace({ children }: { children: ReactNode }) {
	return (
		<div className="@container flex min-h-0 w-full flex-1 flex-col">
			<PageHeader className="h-8" contentClassName="anvil-page" />
			<main className="min-h-0 flex-1 overflow-auto">
				<div className="anvil-page flex min-h-full min-w-0 flex-col gap-5 pt-2 pb-6">
					{children}
				</div>
			</main>
		</div>
	);
}
