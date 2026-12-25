import type { RunMetricSample } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { TermHint } from "../../../../../components/TermHint";
import { fitSignal } from "../../../../../utils/lossCurves";
import { metricFormat } from "../../../../../utils/runMetrics";

/** Reads the two loss curves for the person: does the model still generalize? */
export function RunFitNote({ samples }: { samples: RunMetricSample[] }) {
	const { formatNumber } = useFormat();
	const signal = fitSignal(samples);
	if (!signal) return null;
	return (
		<p className="text-muted-foreground text-xs">
			{signal.kind === "healthy" ? (
				<Trans>
					Validation loss is at or near its best, so there is no sign of
					overfitting.
				</Trans>
			) : (
				<Trans>
					Validation loss was best at step {formatNumber(signal.bestStep)} (
					{formatNumber(
						signal.bestValue,
						metricFormat("loss", signal.bestValue),
					)}
					), while training loss kept falling. That is a sign of overfitting.
				</Trans>
			)}{" "}
			<TermHint
				term={signal.kind === "healthy" ? "validationLoss" : "overfitting"}
			/>
		</p>
	);
}
