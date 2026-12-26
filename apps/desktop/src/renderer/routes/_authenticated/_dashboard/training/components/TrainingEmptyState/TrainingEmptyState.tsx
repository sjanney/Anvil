import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Link } from "@tanstack/react-router";
import { LuActivity, LuBot, LuPlus } from "react-icons/lu";
import { TrainingTemplates } from "../../../components/TrainingTemplates";

export function TrainingEmptyState({
	onAskAgent,
	onOpenResult,
}: {
	onAskAgent: (prompt?: string) => void;
	/** Opens a folder that another person exported. */
	onOpenResult: () => void;
}) {
	return (
		<div className="grid items-start gap-4 @min-[820px]:grid-cols-[minmax(0,1fr)_minmax(18rem,1fr)]">
			<section className="space-y-3 rounded-lg border border-border/70 bg-[var(--anvil-surface)] p-4">
				<LuActivity
					aria-hidden
					className="size-5 text-[var(--anvil-ink-blue)]"
				/>
				<h2 className="font-semibold text-lg leading-6 tracking-tight">
					<Trans>No runs yet</Trans>
				</h2>
				<div className="flex flex-wrap gap-2">
					<Button size="xs" onClick={() => onAskAgent()}>
						<LuBot aria-hidden />
						<Trans>Create with AI</Trans>
					</Button>
					<Button asChild size="xs" variant="outline">
						<Link to="/training" search={{ newRun: true }}>
							<LuPlus aria-hidden />
							<Trans>New run</Trans>
						</Link>
					</Button>
					<Button size="xs" variant="ghost" onClick={onOpenResult}>
						<Trans>Open result</Trans>
					</Button>
					<Button asChild size="xs" variant="ghost">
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
