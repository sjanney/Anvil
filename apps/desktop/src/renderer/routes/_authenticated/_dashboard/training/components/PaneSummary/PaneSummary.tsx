import type { ReactNode } from "react";

/** The sentence that says what the page shows, and how far to trust it. */
export function PaneSummary({
	icon,
	title,
	action,
	children,
}: {
	icon?: ReactNode;
	title: ReactNode;
	/** The next step that follows from the sentence. */
	action?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<section className="flex min-w-0 flex-wrap items-start gap-3">
			{icon}
			<div className="min-w-0 flex-1 basis-72 space-y-1">
				<h2 className="text-balance break-words font-semibold text-lg leading-6 tracking-tight">
					{title}
				</h2>
				{children && (
					<div className="max-w-[80ch] text-[13px] text-muted-foreground">
						{children}
					</div>
				)}
			</div>
			{action}
		</section>
	);
}
