import { Trans } from "@lingui/react/macro";
import { i18n } from "@superset/i18n";
import { Button } from "@superset/ui/button";
import { LuActivity, LuBot, LuPencil } from "react-icons/lu";
import { TRAINING_SUGGESTIONS } from "../../../../constants";

interface TrainingEmptyStateProps {
	onAskAgent: (prompt?: string) => void;
	isAskingAgent: boolean;
	onNewRun: () => void;
}

export function TrainingEmptyState({
	onAskAgent,
	isAskingAgent,
	onNewRun,
}: TrainingEmptyStateProps) {
	return (
		<div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-10 py-12">
			<div className="flex flex-col items-start gap-4">
				<div className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
					<LuActivity className="size-5" />
				</div>
				<div className="space-y-2">
					<h2 className="font-semibold text-lg tracking-tight">
						<Trans>What do you want to train?</Trans>
					</h2>
					<p className="max-w-sm text-muted-foreground text-sm leading-relaxed">
						<Trans>
							Describe it to your agent. It writes the code, launches the run,
							and reports back while it trains.
						</Trans>
					</p>
				</div>
				<div className="flex flex-wrap items-center gap-2">
					<Button
						size="sm"
						onClick={() => onAskAgent()}
						disabled={isAskingAgent}
					>
						<LuBot className="size-3.5" />
						<Trans>Create with AI</Trans>
					</Button>
					<Button
						variant="ghost"
						size="sm"
						className="text-muted-foreground"
						onClick={onNewRun}
					>
						<LuPencil className="size-3.5" />
						<Trans>Write a run spec</Trans>
					</Button>
				</div>
			</div>
			<div className="space-y-2 border-border/60 border-t pt-6">
				<h3 className="mb-3 font-medium text-muted-foreground text-xs">
					<Trans>Suggested</Trans>
				</h3>
				<div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
					{TRAINING_SUGGESTIONS.map((suggestion) => (
						<button
							key={suggestion.id}
							type="button"
							disabled={isAskingAgent}
							onClick={() => onAskAgent(suggestion.prompt)}
							className="flex flex-col items-start gap-1 rounded-md px-3 py-3 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"
						>
							<span className="font-medium text-sm">
								{i18n._(suggestion.name)}
							</span>
							<span className="line-clamp-2 text-muted-foreground text-xs">
								{i18n._(suggestion.description)}
							</span>
						</button>
					))}
				</div>
			</div>
		</div>
	);
}
