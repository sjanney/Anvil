import type { RunEventKind } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";

interface RunActivityProps {
	events: {
		id: number;
		runId: string;
		kind: RunEventKind;
		createdAt: number;
		name: string;
		regression: { baselineRunId: string } | null;
	}[];
	onSelect: (id: string, baselineId?: string) => void;
}

export function RunActivity({ events, onSelect }: RunActivityProps) {
	const { t } = useLingui();
	const { formatDateTime } = useFormat();
	const labels: Record<RunEventKind, string> = {
		"run.completed": t`Completed`,
		"run.failed": t`Failed`,
		"eval.regressed": t`Evaluation regressed`,
	};
	return (
		<section className="rounded-lg border p-4">
			<h2 className="mb-2 text-sm font-medium">
				<Trans>Activity</Trans>
			</h2>
			{events.length === 0 && (
				<p className="text-sm text-muted-foreground">
					<Trans>No events yet</Trans>
				</p>
			)}
			<ul className="space-y-1 text-sm">
				{events.map((event) => (
					<li key={event.id}>
						<Button
							className="h-auto w-full justify-start gap-3 px-2 py-1.5 text-left"
							variant="ghost"
							onClick={() =>
								onSelect(event.runId, event.regression?.baselineRunId)
							}
						>
							<span className="min-w-0 grow truncate">{event.name}</span>
							<span>{labels[event.kind]}</span>
							<span className="text-muted-foreground">
								{formatDateTime(event.createdAt)}
							</span>
						</Button>
					</li>
				))}
			</ul>
		</section>
	);
}
