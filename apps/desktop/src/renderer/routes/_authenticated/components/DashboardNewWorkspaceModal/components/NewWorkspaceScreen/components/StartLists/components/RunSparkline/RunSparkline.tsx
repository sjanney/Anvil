import { sparklinePath } from "./utils/sparklinePath";

const WIDTH = 54;
const HEIGHT = 16;

/** The shape of a curve. The number beside it carries the value. */
export function RunSparkline({ values }: { values: readonly number[] }) {
	const path = sparklinePath(values, WIDTH, HEIGHT);
	if (!path) return null;
	return (
		<svg
			aria-hidden="true"
			viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
			className="h-4 w-[54px] shrink-0 text-muted-foreground/60"
		>
			<path
				d={path}
				fill="none"
				stroke="currentColor"
				strokeWidth={1.5}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}
