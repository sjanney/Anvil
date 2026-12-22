import { cn } from "@superset/ui/utils";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

/** Opens and closes its content with one height and fade movement. */
export function AnvilCollapse({
	open,
	id,
	className,
	children,
}: {
	open: boolean;
	id?: string;
	className?: string;
	children: ReactNode;
}) {
	const reducedMotion = useReducedMotion();
	return (
		<AnimatePresence initial={false}>
			{open && (
				<motion.div
					id={id}
					initial={{ height: 0, opacity: 0 }}
					animate={{ height: "auto", opacity: 1 }}
					exit={{ height: 0, opacity: 0 }}
					transition={{
						duration: reducedMotion ? 0 : 0.2,
						ease: [0.25, 1, 0.5, 1],
					}}
					className={cn("min-w-0 overflow-hidden", className)}
				>
					{children}
				</motion.div>
			)}
		</AnimatePresence>
	);
}
