import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import { LuActivity, LuBot } from "react-icons/lu";
import { TrainingTemplates } from "../../../../../components/TrainingTemplates";

export function TrainingEmptyState({
	onAskAgent,
}: {
	onAskAgent: (prompt?: string) => void;
}) {
	return (
		<div className="grid items-start gap-4 @min-[820px]:grid-cols-[minmax(0,1fr)_minmax(18rem,1fr)]">
			<section className="space-y-4 rounded-xl border border-border bg-card p-5">
				<LuActivity
					aria-hidden
					className="size-5 text-[var(--anvil-ink-blue)]"
				/>
				<h2 className="font-medium text-xl tracking-tight">
					<Trans>No runs yet</Trans>
				</h2>
				<div className="flex flex-wrap gap-2">
					<Button
						size="sm"
						className="rounded-full"
						onClick={() => onAskAgent()}
					>
						<LuBot aria-hidden />
						<Trans>Create with AI</Trans>
					</Button>
					<Button asChild size="sm" variant="outline" className="rounded-full">
						<Link to="/training/compute">
							<Trans>Check my setup</Trans>
						</Link>
					</Button>
				</div>
			</section>
			<TrainingTemplates onSelect={onAskAgent} />
		</div>
	);
}
