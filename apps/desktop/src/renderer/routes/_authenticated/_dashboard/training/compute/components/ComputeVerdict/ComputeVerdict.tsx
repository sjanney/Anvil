import type { ReactNode } from "react";

/** The sentence that says what the rest of the page shows. */
export function ComputeVerdict({
	title,
	children,
}: {
	title: ReactNode;
	children?: ReactNode;
}) {
	return (
		<section className="min-w-0 space-y-0.5">
			<h2 className="break-words font-semibold text-[15px] leading-snug">
				{title}
			</h2>
			{children && (
				<div className="max-w-[80ch] text-[13px] text-muted-foreground">
					{children}
				</div>
			)}
		</section>
	);
}
