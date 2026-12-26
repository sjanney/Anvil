import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import type { ReactNode } from "react";
import { PaneSection } from "../../../../../components/PaneSection";
import type { RunRecord } from "../../../../../types";
import { type RunHint, runHints } from "./utils/runHints";

/** Tells a person who is new to training what to do with a finished run. */
export function RunHints({ run }: { run: RunRecord }) {
	const { formatNumber } = useFormat();
	const hints = runHints(run);
	if (hints.length === 0) return null;
	const text = (hint: RunHint): ReactNode => {
		switch (hint.kind) {
			case "onlyTraining":
				return (
					<Trans>
						This run measured only the training loss. That does not show how the
						model does on new data. Hold some rows back and measure them too.
					</Trans>
				);
			case "fewHeldOut":
				return (
					<Trans>
						Only {formatNumber(hint.rows)} rows were held back, so the
						validation loss can change a lot by chance. More rows give a safer
						answer.
					</Trans>
				);
			case "manyLeftOut":
				return (
					<Trans>
						{formatNumber(hint.share, {
							style: "percent",
							maximumFractionDigits: 0,
						})}{" "}
						of the rows were left out. Check the reasons before you trust the
						result.
					</Trans>
				);
			case "overfitting":
				return (
					<Trans>
						The best point was step {formatNumber(hint.bestStep)}. Try to stop
						near it, or train on more varied data.
					</Trans>
				);
			case "stillImproving":
				return (
					<Trans>
						Validation loss was still falling at the end. More steps may lower
						it further.
					</Trans>
				);
			case "noProgress":
				return (
					<Trans>
						Validation loss did not get better than at the start. Check that the
						data is what you expect, then try another learning rate.
					</Trans>
				);
		}
	};
	return (
		<PaneSection title={<Trans>Before the next run</Trans>}>
			<ul className="max-w-prose list-disc space-y-1 pl-4 text-[13px]">
				{hints.map((hint) => (
					<li key={hint.kind}>{text(hint)}</li>
				))}
			</ul>
		</PaneSection>
	);
}
