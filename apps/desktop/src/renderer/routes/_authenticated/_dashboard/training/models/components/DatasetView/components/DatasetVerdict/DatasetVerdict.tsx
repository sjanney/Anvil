import type { DatasetFormat } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { PaneSummary } from "../../../../../components/PaneSummary";

/** Whether the built-in fine-tuning can read the rows, and what a row is. */
export function DatasetVerdict({
	format,
	totalRows,
}: {
	format: DatasetFormat | null;
	totalRows: number | null;
}) {
	const { formatNumber } = useFormat();
	return (
		<PaneSummary
			title={
				format ? (
					<Trans>Ready for fine-tuning as it is</Trans>
				) : (
					<Trans>Needs some work before fine-tuning</Trans>
				)
			}
		>
			<p className="tabular-nums">
				{totalRows !== null && <Trans>{formatNumber(totalRows)} rows.</Trans>}{" "}
				{format === "chat" ? (
					<Trans>Each row is a conversation.</Trans>
				) : format === "pairs" ? (
					<Trans>Each row has a prompt and an answer.</Trans>
				) : format === "text" ? (
					<Trans>Each row is a piece of text.</Trans>
				) : (
					<Trans>
						The built-in fine-tuning cannot read these columns, or there is no
						split named train.
					</Trans>
				)}{" "}
				{format && (
					<Trans>
						Anvil holds some rows back to measure the validation loss.
					</Trans>
				)}
			</p>
		</PaneSummary>
	);
}
