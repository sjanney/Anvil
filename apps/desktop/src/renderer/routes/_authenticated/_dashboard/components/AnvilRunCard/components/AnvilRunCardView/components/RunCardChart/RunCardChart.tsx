import type { RunMetricSample } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { RunProgressChart } from "renderer/routes/_authenticated/_dashboard/training/components/RunProgressChart";
import {
	RUN_COLORS,
	RUN_DASHES,
} from "renderer/routes/_authenticated/_dashboard/training/constants";
import { lossCurves } from "renderer/routes/_authenticated/_dashboard/training/utils/lossCurves";

/** The curve of a run. When it was also checked on held-out rows, both losses. */
export function RunCardChart({
	name,
	samples,
	live,
}: {
	name: string;
	samples: RunMetricSample[];
	live: boolean;
}) {
	const { t } = useLingui();
	const losses = lossCurves(samples);
	if (!losses)
		return (
			<RunProgressChart compact live={live} series={[{ name, samples }]} />
		);
	// Only the losses, so that both curves share one scale.
	const training = losses.training.flatMap(({ step, values: { loss } }) =>
		loss === undefined ? [] : [{ step, values: { loss } }],
	);
	const series = [
		{ name: t`Training loss`, samples: training },
		{ name: t`Validation loss`, samples: losses.validation },
	];
	return (
		<>
			<RunProgressChart compact live={live} series={series} />
			<ul className="flex flex-wrap gap-x-3 text-muted-foreground text-xs">
				{series.map(({ name: label }, index) => (
					<li key={label} className="inline-flex items-center gap-1.5">
						<svg aria-hidden="true" className="h-2 w-5 shrink-0">
							<line
								x1="0"
								y1="4"
								x2="100%"
								y2="4"
								strokeWidth={2}
								stroke={RUN_COLORS[index]}
								strokeDasharray={RUN_DASHES[index]}
							/>
						</svg>
						{label}
					</li>
				))}
			</ul>
		</>
	);
}
