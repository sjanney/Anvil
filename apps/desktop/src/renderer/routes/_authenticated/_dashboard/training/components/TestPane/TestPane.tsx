import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PageHeader } from "../../../components/PageHeader";

/** Playground and Evals: one row with the tabs, and the page fills the rest. */
export function TestPane({
	title,
	actions,
	children,
}: {
	title: string;
	actions?: ReactNode;
	children: ReactNode;
}) {
	const { t } = useLingui();
	const tabs = [
		{ to: "/training/playground", label: t`Playground` },
		{ to: "/training/evals", label: t`Evals` },
	] as const;
	return (
		<div className="@container flex h-full min-h-0 w-full min-w-0 flex-1 flex-col bg-background">
			<h1 className="sr-only">{title}</h1>
			<PageHeader
				className="border-border border-b"
				contentClassName="px-2"
				start={
					<nav
						aria-label={t({ message: "Test", context: "training section" })}
						className="no-drag flex gap-0.5"
					>
						{tabs.map(({ to, label }) => (
							<Link
								key={to}
								to={to}
								activeOptions={{ exact: true, includeSearch: false }}
								className="flex h-7 items-center rounded-md px-2.5 text-[13px] text-muted-foreground hover:bg-fill-hover focus-visible:outline"
								activeProps={{ className: "bg-fill-selected text-foreground" }}
							>
								{label}
							</Link>
						))}
					</nav>
				}
				end={actions}
			/>
			{children}
		</div>
	);
}
