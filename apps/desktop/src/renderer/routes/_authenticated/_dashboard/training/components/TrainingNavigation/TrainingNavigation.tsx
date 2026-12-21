import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { LuBoxes, LuFlaskConical, LuListChecks } from "react-icons/lu";

export function TrainingNavigation() {
	const { t } = useLingui();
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
