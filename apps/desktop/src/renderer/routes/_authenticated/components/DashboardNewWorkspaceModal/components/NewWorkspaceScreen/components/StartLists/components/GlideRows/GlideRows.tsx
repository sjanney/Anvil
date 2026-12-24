import { cn } from "@superset/ui/utils";
import { type ReactNode, useRef } from "react";

export const START_ROW_CLASS =
	"flex h-8 w-full min-w-0 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset";

/** A list with one highlight that glides to the row under the pointer or the focus. */
export function GlideRows({
	className,
	onLeave,
	children,
}: {
	className?: string;
	onLeave?: () => void;
	children: ReactNode;
}) {
	const highlight = useRef<HTMLSpanElement>(null);
	const show = (target: EventTarget) => {
		const row = (target as Element).closest<HTMLElement>("li");
		const mark = highlight.current;
		if (!row || !mark) return;
		// Without this it would fly in from the row that was left last.
		if (mark.style.opacity !== "1") {
			mark.style.transitionProperty = "opacity";
			mark.getBoundingClientRect();
		}
		mark.style.translate = `${row.offsetLeft}px ${row.offsetTop}px`;
		mark.style.width = `${row.offsetWidth}px`;
		mark.getBoundingClientRect();
		mark.style.transitionProperty = "";
		mark.style.opacity = "1";
	};
	const hide = () => {
		if (highlight.current) highlight.current.style.opacity = "0";
		onLeave?.();
	};
	return (
		<div className="relative">
			<span
				ref={highlight}
				aria-hidden
				style={{ opacity: 0 }}
				className="pointer-events-none absolute top-0 left-0 h-8 rounded-lg bg-fill-hover transition-[translate,opacity] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity"
			/>
			<ul
				className={cn("relative", className)}
				onPointerOver={({ target }) => show(target)}
				onPointerLeave={hide}
				onFocus={({ target }) => show(target)}
				onBlur={hide}
			>
				{children}
			</ul>
		</div>
	);
}
