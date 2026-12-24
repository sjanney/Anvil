export const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

const ENTER_MS = 320;
const ENTER_STAGGER_MS = 45;
const RESIZE_MS = 260;

export type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;

export function prefersReducedMotion() {
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The first frame that puts an element at `to` back over `from`. */
export function glideStart(
	from: Box,
	to: Box,
	fit: "resize" | "scale" | "move",
): Keyframe {
	const x = from.left - to.left;
	const y = from.top - to.top;
	const move = `translate(${x}px, ${y}px)`;
	if (fit === "resize")
		return {
			transform: move,
			width: `${from.width}px`,
			height: `${from.height}px`,
		};
	if (fit === "scale")
		return { transform: `${move} scale(${from.width / to.width})` };
	return { transform: move };
}

/** Moves an element from an earlier place on screen to the place it has now. */
export function glideFrom(
	element: HTMLElement,
	from: Box,
	{
		duration,
		fit = "move",
	}: { duration: number; fit?: "resize" | "scale" | "move" },
) {
	const to = element.getBoundingClientRect();
	if (prefersReducedMotion() || to.width === 0) return;
	const end: Keyframe =
		fit === "resize"
			? { transform: "none", width: `${to.width}px`, height: `${to.height}px` }
			: { transform: "none" };
	element.animate(
		[{ transformOrigin: "0 0", ...glideStart(from, to, fit) }, end],
		{ duration, easing: EASE_OUT },
	);
}

export function enterTogether(elements: readonly HTMLElement[], after = 0) {
	const rise = prefersReducedMotion() ? "none" : "translateY(8px)";
	elements.forEach((element, index) => {
		element.animate(
			[
				{ opacity: 0, transform: rise },
				{ opacity: 1, transform: "none" },
			],
			{
				duration: ENTER_MS,
				delay: after + index * ENTER_STAGGER_MS,
				easing: EASE_OUT,
				fill: "backwards",
			},
		);
	});
}

/** Runs a change that resizes an element, then plays the size from old to new. */
export function resizeSmoothly(element: HTMLElement, change: () => void) {
	const from = element.offsetHeight;
	change();
	const to = element.offsetHeight;
	if (from === to || prefersReducedMotion()) return;
	element.animate([{ height: `${from}px` }, { height: `${to}px` }], {
		duration: RESIZE_MS,
		easing: EASE_OUT,
	});
}
