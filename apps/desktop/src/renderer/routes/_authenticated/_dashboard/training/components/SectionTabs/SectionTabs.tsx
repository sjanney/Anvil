import { Link, type LinkProps } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { type ComponentType, useId } from "react";

export interface SectionTab {
	to: LinkProps["to"];
	label: string;
	icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
	exact?: boolean;
}

/** Tabs in the page header that move between the pages of one section. */
export function SectionTabs({
	label,
	tabs,
}: {
	label: string;
	tabs: SectionTab[];
}) {
	const reducedMotion = useReducedMotion();
	const layoutId = useId();
	return (
		<nav
			aria-label={label}
			className="no-drag min-w-0 overflow-x-auto hide-scrollbar"
		>
			<ul className="flex w-max items-stretch gap-1">
				{tabs.map(({ to, label: name, icon: Icon, exact = true }) => (
					<li key={to}>
						<Link
							to={to}
							activeOptions={{ exact, includeSearch: false }}
							className="relative flex h-11 items-center gap-2 px-3 font-medium text-muted-foreground text-sm transition-colors hover:text-foreground focus-visible:outline focus-visible:-outline-offset-2"
							activeProps={{ className: "text-foreground" }}
						>
							{({ isActive }) => (
								<>
									<Icon aria-hidden className="size-4 shrink-0" />
									{name}
									{isActive && (
										<motion.span
											aria-hidden
											layoutId={layoutId}
											transition={{
												duration: reducedMotion ? 0 : 0.25,
												ease: [0.25, 1, 0.5, 1],
											}}
											className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--anvil-ink-blue)]"
										/>
									)}
								</>
							)}
						</Link>
					</li>
				))}
			</ul>
		</nav>
	);
}
