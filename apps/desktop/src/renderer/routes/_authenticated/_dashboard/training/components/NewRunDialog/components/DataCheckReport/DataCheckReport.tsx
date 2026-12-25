import type { DatasetCheck } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { useSkipReasons } from "../../../../hooks/useSkipReasons";

/** One label with this share or more can hide that a model learned nothing else. */
const UNEVEN_SHARE = 0.8;

/** What is wrong with a dataset, with the numbers of the first rows. */
export function DataCheckReport({
	check: { rows, usable, problems, labels },
}: {
	check: Extract<DatasetCheck, { state: "checked" }>;
}) {
	const { t } = useLingui();
	const { formatNumber, formatList } = useFormat();
	const reasons = useSkipReasons();
	const names: Record<string, string> = {
		...reasons,
		copy: t`Copies of another row`,
		long: t`Long rows, which can be cut off`,
		email: t`Email addresses`,
		api_key: t`API keys`,
		card: t`Card numbers`,
	};
	const [top] = labels;
	const labeled = labels.reduce((sum, label) => sum + label.rows, 0);
	const uneven = top && top.rows / labeled >= UNEVEN_SHARE ? top : null;
	return (
		<section className="space-y-2 rounded-xl border border-border p-4 text-sm">
			<h2 className="font-medium">
				<Trans>Data check</Trans>
			</h2>
			<p className="text-muted-foreground">
				<Trans>
					Training can use {formatNumber(usable)} of {formatNumber(rows)} rows.
				</Trans>{" "}
				{problems.length === 0 && !uneven && (
					<Trans>Anvil found no problems.</Trans>
				)}
			</p>
			{(problems.length > 0 || uneven) && (
				<ul className="space-y-1">
					{problems.map(({ kind, rows: count, examples }) => (
						<li
							key={kind}
							className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4"
						>
							<span>{names[kind] ?? kind}</span>
							<span className="text-right tabular-nums">
								{formatNumber(count)}
							</span>
							<span className="col-span-2 text-muted-foreground text-xs">
								{count > examples.length ? (
									<Trans>First rows: {formatList(examples.map(String))}</Trans>
								) : (
									<Trans>Rows: {formatList(examples.map(String))}</Trans>
								)}
							</span>
						</li>
					))}
					{uneven && (
						<li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4">
							<span className="break-words">
								<Trans>Most answers are “{uneven.label}”</Trans>
							</span>
							<span className="text-right tabular-nums">
								{formatNumber(uneven.rows)}
							</span>
						</li>
					)}
				</ul>
			)}
		</section>
	);
}
