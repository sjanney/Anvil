import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import type { ReactNode } from "react";

interface TrainingStatCardsProps {
	running: number;
	queued: number;
	succeeded: number;
	failed: number;
}

function StatCard({ label, value }: { label: ReactNode; value: string }) {
	return (
		<div className="rounded-lg border border-border px-3.5 py-2.5">
			<p className="text-muted-foreground text-xs">{label}</p>
			<p className="mt-0.5 font-medium text-lg tabular-nums leading-tight">
				{value}
			</p>
		</div>
	);
}

export function TrainingStatCards({
	running,
	queued,
	succeeded,
	failed,
}: TrainingStatCardsProps) {
	const { formatNumber } = useFormat();
	return (
		<div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
			<StatCard
				label={<Trans>Running now</Trans>}
				value={formatNumber(running)}
			/>
			<StatCard
				label={<Trans>Waiting for a GPU</Trans>}
				value={formatNumber(queued)}
			/>
			<StatCard
				label={<Trans>Completed</Trans>}
				value={formatNumber(succeeded)}
			/>
			<StatCard label={<Trans>Failed</Trans>} value={formatNumber(failed)} />
		</div>
	);
}
