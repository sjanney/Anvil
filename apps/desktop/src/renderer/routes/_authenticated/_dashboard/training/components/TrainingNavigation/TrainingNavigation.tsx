import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import {
	LuActivity,
	LuBoxes,
	LuFlaskConical,
	LuListChecks,
	LuServer,
} from "react-icons/lu";

export function TrainingNavigation() {
	const { t } = useLingui();
	const tabs = [
		{ to: "/training", label: t`Training runs`, icon: LuActivity },
		{ to: "/training/models", label: t`Models`, icon: LuBoxes },
		{ to: "/training/playground", label: t`Playground`, icon: LuFlaskConical },
		{ to: "/training/evals", label: t`Evals`, icon: LuListChecks },
		{ to: "/training/compute", label: t`Compute`, icon: LuServer },
	] as const;
	return (
		<nav
			aria-label={t`Training runs`}
			className="no-drag min-w-0 overflow-x-auto hide-scrollbar"
		>
			<ul className="flex w-max items-stretch gap-1">
				{tabs.map(({ to, label, icon: Icon }) => (
					<li key={to}>
						<Link
							to={to}
							activeOptions={{ exact: true }}
							className="relative flex h-11 items-center gap-2 border-b-2 border-transparent px-3 font-medium text-muted-foreground text-sm hover:text-foreground focus-visible:outline focus-visible:-outline-offset-2"
							activeProps={{
								className: "border-[var(--anvil-ink-blue)] text-foreground",
							}}
						>
							<Icon aria-hidden className="size-4 shrink-0" />
							{label}
						</Link>
					</li>
				))}
			</ul>
		</nav>
	);
}
