import type { ReactNode } from "react";

/** What to know or do now, before the details of the page. */
export function PaneCallout({
	title,
	action,
	children,
}: {
	title?: ReactNode;
	action?: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-[color-mix(in_oklab,var(--foreground)_8%,var(--background))] py-2.5 pr-2.5 pl-3.5 text-[13px]">
			<div className="flex min-w-0 flex-1 basis-72 flex-wrap gap-x-3 gap-y-0.5">
				{title && <h3 className="shrink-0 font-medium">{title}</h3>}
				<div className="min-w-0 max-w-[80ch] flex-1 basis-72">{children}</div>
			</div>
			{action}
		</section>
	);
}
