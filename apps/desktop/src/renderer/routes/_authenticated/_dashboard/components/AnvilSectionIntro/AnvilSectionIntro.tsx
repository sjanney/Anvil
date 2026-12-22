import type { ReactNode } from "react";

export function AnvilSectionIntro({
	title,
	description,
	actions,
}: {
	title: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
}) {
	return (
		<div className="flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-3">
			<div className="min-w-0 space-y-1">
				<h1 className="font-medium text-[clamp(1.75rem,3cqw,2.5rem)] leading-tight tracking-tight">
					{title}
				</h1>
				{description && (
					<p className="max-w-prose text-muted-foreground text-sm">
						{description}
					</p>
				)}
			</div>
			{actions && <div className="flex flex-wrap gap-2">{actions}</div>}
		</div>
	);
}
