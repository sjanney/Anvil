import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import type { ReactNode } from "react";
import { PaneSection } from "../../../../../components/PaneSection";
import type { HubEntry } from "../../../../../hooks/useHubCatalog";
import { licenseLabel } from "../../../../../utils/hubModel";

const TASKS: Record<string, ReactNode> = {
	"text-generation": <Trans>Text generation</Trans>,
	"image-text-to-text": <Trans>Image and text to text</Trans>,
	"feature-extraction": <Trans>Feature extraction</Trans>,
	"text-to-image": <Trans>Text to image</Trans>,
};

export function ModelFacts({ entry }: { entry: HubEntry }) {
	const { formatNumber } = useFormat();
	const compact = (value: number) =>
		formatNumber(value, { notation: "compact", maximumFractionDigits: 1 });
	const rows: { key: string; label: ReactNode; value: ReactNode }[] = [
		{
			key: "parameters",
			label: <Trans>Parameters</Trans>,
			value: entry.parameters ? compact(entry.parameters) : null,
		},
		{
			key: "type",
			label: <Trans context="kind of model">Type</Trans>,
			value: entry.task && (TASKS[entry.task] ?? entry.task),
		},
		{
			key: "license",
			label: <Trans>License</Trans>,
			value: licenseLabel(entry.license),
		},
		{
			key: "downloads",
			label: <Trans>Downloads</Trans>,
			value: compact(entry.downloads),
		},
		{
			key: "likes",
			label: <Trans>Likes</Trans>,
			value: formatNumber(entry.likes),
		},
		{
			key: "access",
			label: <Trans context="who can download a model">Access</Trans>,
			value: entry.gated ? (
				<Trans>Needs approval on Hugging Face</Trans>
			) : (
				<Trans context="anyone can download the model">Open</Trans>
			),
		},
	];
	return (
		<PaneSection title={<Trans>Details</Trans>}>
			<dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 text-[13px]">
				{rows
					.filter(({ value }) => value)
					.map(({ key, label, value }) => (
						<div key={key} className="contents">
							<dt className="py-1 text-muted-foreground">{label}</dt>
							<dd className="min-w-0 break-words py-1 tabular-nums">{value}</dd>
						</div>
					))}
			</dl>
		</PaneSection>
	);
}
