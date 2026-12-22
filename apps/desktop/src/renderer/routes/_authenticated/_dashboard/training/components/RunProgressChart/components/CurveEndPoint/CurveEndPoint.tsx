/** The last point of a curve. It pulses while the curve still grows. */
export function CurveEndPoint({
	x,
	y,
	color,
	live,
}: {
	x: number;
	y: number;
	color?: string;
	live: boolean;
}) {
	return (
		<span
			aria-hidden
			className="absolute top-0 left-0 motion-safe:transition-transform motion-safe:duration-[400ms] motion-safe:ease-out"
			style={{ transform: `translate(${x}px, ${y}px)` }}
		>
			<span className="absolute -top-1 -left-1 size-2 motion-safe:animate-in motion-safe:zoom-in-0 motion-safe:fill-mode-both motion-safe:delay-300 motion-safe:duration-200">
				{live && (
					<span
						className="absolute inset-0 rounded-full opacity-50 motion-safe:animate-ping motion-safe:[animation-duration:2s]"
						style={{ backgroundColor: color }}
					/>
				)}
				<span
					className="absolute inset-0 rounded-full ring-2 ring-card"
					style={{ backgroundColor: color }}
				/>
			</span>
		</span>
	);
}
