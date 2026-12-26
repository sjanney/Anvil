const GAP = 8;

/** Names the line at the best step. It is SVG, so a saved picture has it too. */
export function BestPointLabel({
	viewBox,
	isEarly,
	value,
	step,
}: {
	/** The line. The chart sets it. */
	viewBox?: { x?: number; y?: number };
	/** There is no room before the line. */
	isEarly: boolean;
	value: string;
	step: string;
}) {
	const x = (viewBox?.x ?? 0) + (isEarly ? GAP : -GAP);
	return (
		<text
			x={x}
			y={(viewBox?.y ?? 0) + 14}
			textAnchor={isEarly ? "start" : "end"}
			className="text-xs"
		>
			<tspan x={x} className="fill-foreground font-medium">
				{value}
			</tspan>
			<tspan x={x} dy={16} className="fill-muted-foreground">
				{step}
			</tspan>
		</text>
	);
}
