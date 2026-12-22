import { cn } from "@superset/ui/utils";

export function CompletedMark({ draw }: { draw: boolean }) {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			aria-hidden="true"
			className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400"
		>
			<path
				d="M4.5 12.5l5 5L20 6.5"
				strokeWidth={3}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeDasharray={26}
				className={cn(
					draw &&
						"motion-safe:[animation:check-draw_0.45s_cubic-bezier(0.5,0,0.25,1)_0.1s_both]",
				)}
			/>
		</svg>
	);
}
