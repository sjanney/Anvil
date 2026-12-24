import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import type { RunDataReport } from "../../../../../types";

const HASH_LENGTH = 8;

/** The rows that the recipe used, held out and left out. */
export function RunDataRows({ report }: { report: RunDataReport }) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const reasons: Record<string, string> = {
		too_long: t`No answer inside the length limit`,
		empty_content: t`Empty content`,
		broken_turns: t`Broken conversation`,
		no_answer: t`No assistant answer`,
		no_columns: t`No column that the recipe can read`,
		template_error: t`Refused by the chat template`,
	};
	const skipped = Object.entries(report.skipped);
	const revisions = [report.model, report.dataset].flatMap((source) =>
		source?.revision ? [source] : [],
	);
	const rows = [
		{
			key: "used",
			label: <Trans context="rows of training data">Used</Trans>,
			value: formatNumber(report.used),
		},
		{
			key: "heldOut",
			label: <Trans context="rows of training data">Held out</Trans>,
			value: formatNumber(report.held_out),
		},
		{
			key: "skipped",
			label: <Trans context="rows of training data">Left out</Trans>,
			value: formatNumber(skipped.reduce((sum, [, count]) => sum + count, 0)),
		},
		...skipped.map(([reason, count]) => ({
			key: reason,
			label: <span className="pl-3">{reasons[reason] ?? reason}</span>,
			value: formatNumber(count),
		})),
	];
	return (
		<section>
			<h3 className="mb-1 text-muted-foreground text-xs">
				<Trans>Data rows</Trans>
			</h3>
			<dl className="grid grid-cols-[minmax(0,16rem)_auto] justify-start gap-x-3 text-[13px]">
				{rows.map(({ key, label, value }) => (
					<div key={key} className="contents">
						<dt className="py-1 text-muted-foreground">{label}</dt>
						<dd className="py-1 text-right tabular-nums">{value}</dd>
					</div>
				))}
			</dl>
			{revisions.map(({ id, revision }) => (
				<p
					key={id}
					className="select-text truncate py-1 font-mono text-muted-foreground text-xs"
					title={revision ?? undefined}
				>
					{id} {revision?.slice(0, HASH_LENGTH)}
				</p>
			))}
		</section>
	);
}
