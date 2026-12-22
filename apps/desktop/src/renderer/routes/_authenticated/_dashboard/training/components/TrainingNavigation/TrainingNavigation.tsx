import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import { LuBoxes, LuFlaskConical, LuListChecks } from "react-icons/lu";

export function TrainingNavigation() {
	const { t } = useLingui();
	const reducedMotion = useReducedMotion();
	const tabs = [
		{ to: "/training/models", label: t`Browse`, icon: LuBoxes },
		{ to: "/training/playground", label: t`Playground`, icon: LuFlaskConical },
		{ to: "/training/evals", label: t`Evals`, icon: LuListChecks },
	] as const;
	return (
		<nav
			aria-label={t`Models`}
			className="no-drag min-w-0 overflow-x-auto hide-scrollbar"
		>
			<ul className="flex w-max items-stretch gap-1">
				{tabs.map(({ to, label, icon: Icon }) => (
					<li key={to}>
						<Link
							to={to}
							activeOptions={{ exact: true, includeSearch: false }}
							className="relative flex h-11 items-center gap-2 px-3 font-medium text-muted-foreground text-sm transition-colors hover:text-foreground focus-visible:outline focus-visible:-outline-offset-2"
							activeProps={{ className: "text-foreground" }}
						>
							{({ isActive }) => (
								<>
									<Icon aria-hidden className="size-4 shrink-0" />
									{label}
									{isActive && (
										<motion.span
											aria-hidden
											layoutId="training-navigation-active"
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
