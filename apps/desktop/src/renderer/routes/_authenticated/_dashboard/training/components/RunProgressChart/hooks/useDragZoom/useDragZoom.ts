import { type MouseEvent, useEffect, useRef, useState } from "react";

/** An end is infinite when the drag left the chart there. */
export interface StepRange {
	from: number;
	to: number;
}

interface ChartPointer {
	activeLabel?: string | number;
}

const ordered = ({ from, to }: StepRange): StepRange => ({
	from: Math.min(from, to),
	to: Math.max(from, to),
});

/** Selects a range of steps by dragging across a Recharts chart. */
export function useDragZoom(enabled: boolean) {
	const [range, setRange] = useState<StepRange | null>(null);
	const [drag, setDrag] = useState<StepRange | null>(null);
	const dragRef = useRef<StepRange | null>(null);
	const isDragging = drag !== null;

	const update = (next: StepRange | null) => {
		dragRef.current = next;
		setDrag(next);
	};

	useEffect(() => {
		if (!isDragging) return;
		// The mouse is often released outside the chart.
		const finish = () => {
			const selected = dragRef.current;
			dragRef.current = null;
			setDrag(null);
			if (selected && selected.from !== selected.to)
				setRange(ordered(selected));
		};
		window.addEventListener("mouseup", finish);
		return () => window.removeEventListener("mouseup", finish);
	}, [isDragging]);

	return {
		range,
		selection: drag && drag.from !== drag.to ? ordered(drag) : null,
		reset: () => setRange(null),
		handlers: enabled
			? {
					onMouseDown: (
						at: ChartPointer | null,
						event?: { button?: number },
					) => {
						if (at?.activeLabel === undefined || event?.button) return;
						const step = Number(at.activeLabel);
						update({ from: step, to: step });
					},
					onMouseMove: (at: ChartPointer | null) => {
						if (!dragRef.current || at?.activeLabel === undefined) return;
						update({ ...dragRef.current, to: Number(at.activeLabel) });
					},
					// A fast drag skips the last steps before the edge.
					onMouseLeave: (_: unknown, event: MouseEvent) => {
						if (!dragRef.current) return;
						const { left, right } = event.currentTarget.getBoundingClientRect();
						if (event.clientX >= right)
							update({ ...dragRef.current, to: Number.POSITIVE_INFINITY });
						else if (event.clientX <= left)
							update({ ...dragRef.current, to: Number.NEGATIVE_INFINITY });
					},
				}
			: {},
	};
}
