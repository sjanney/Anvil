import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { PageHeader } from "../../../components/PageHeader";

export function TrainingWorkspace({
	tabs,
	children,
}: {
	tabs?: ReactNode;
	children: ReactNode;
}) {
	return (
		<div className="@container flex min-h-0 w-full flex-1 flex-col">
			<PageHeader
				className={tabs ? "border-border border-b bg-background" : "h-8"}
				contentClassName="anvil-page"
				start={tabs}
			/>
			<main className="min-h-0 flex-1 overflow-auto">
				<div
					className={cn(
						"anvil-page flex min-h-full min-w-0 flex-col gap-5 pb-6",
						tabs ? "pt-6" : "pt-2",
					)}
				>
					{children}
				</div>
			</main>
		</div>
	);
}
