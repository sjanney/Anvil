import { useFormat } from "@superset/i18n/use-format";
import { animate, useReducedMotion } from "framer-motion";
import { useLayoutEffect, useRef } from "react";
import { metricFormat } from "../../training/utils/runMetrics";

const COUNT_SECONDS = 0.6;

/** A result that counts to its next value. The first value shows at once. */
export function AnvilMetricNumber({
	metric,
	value,
	className,
}: {
	metric: string;
	value: number;
	className?: string;
}) {
	const { formatNumber } = useFormat();
	const reducedMotion = useReducedMotion();
	const ref = useRef<HTMLSpanElement>(null);
	const shown = useRef(value);

	useLayoutEffect(() => {
		const element = ref.current;
		if (!element || shown.current === value) return;
		if (reducedMotion) {
			shown.current = value;
			return;
		}
		const show = (next: number) => {
			shown.current = next;
			element.textContent = formatNumber(next, metricFormat(metric, next));
		};
		show(shown.current);
		const count = animate(shown.current, value, {
			duration: COUNT_SECONDS,
			ease: "easeOut",
			onUpdate: show,
			onComplete: () => show(value),
		});
		return () => count.stop();
	}, [metric, value, reducedMotion, formatNumber]);

	return (
		<span ref={ref} className={className}>
			{formatNumber(value, metricFormat(metric, value))}
		</span>
	);
}
