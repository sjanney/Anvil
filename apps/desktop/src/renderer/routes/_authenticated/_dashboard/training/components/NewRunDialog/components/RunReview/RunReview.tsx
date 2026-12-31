import type { GuidedRun, TrainingCompute } from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { PaidSetupNote } from "renderer/routes/_authenticated/_dashboard/components/PaidSetupNote";
import { recipeForms, type TrainingRecipe } from "../../recipes";
import type { PlaceOption } from "../../utils/placeOptions";

export function RunReview({
	draft,
	recipe,
	compute,
	paid,
	placeName,
	maxMinutes,
}: {
	draft: GuidedRun;
	recipe: TrainingRecipe;
	compute?: TrainingCompute | null;
	/** Set for a run on a rented GPU. */
	paid?: PlaceOption;
	/** Set for a run that trains somewhere else. */
	placeName: string | null;
	maxMinutes: number | null;
}) {
	const { formatNumber, formatCurrency } = useFormat();
	const hourly = formatCurrency(paid?.usdPerHour ?? 0);
	const { name: recipeName, device, facts: more } = recipeForms[recipe];
	const facts = [
		{ key: "name", label: <Trans>Name</Trans>, value: draft.name },
		{
			key: "recipe",
			label: <Trans>Recipe</Trans>,
			value: recipeName,
		},
		placeName
			? { key: "place", label: <Trans>Runs on</Trans>, value: placeName }
			: {
					key: "device",
					label: <Trans>Device</Trans>,
					value: device?.(draft, compute) ?? <Trans>CPU</Trans>,
				},
		...("model" in draft
			? [
					{ key: "model", label: <Trans>Model</Trans>, value: draft.model },
					{
						key: "dataset",
						label: <Trans>Dataset</Trans>,
						value: draft.dataset,
					},
				]
			: []),
		...(more?.(draft) ?? []).map((fact) => ({
			...fact,
			value: formatNumber(fact.value),
		})),
		{
			key: "limit",
			label: <Trans>Time limit</Trans>,
			value:
				maxMinutes === null
					? null
					: formatNumber(maxMinutes, {
							style: "unit",
							unit: "minute",
							unitDisplay: "long",
						}),
		},
		...(paid
			? [
					{
						key: "price",
						label: <Trans>Price</Trans>,
						value: <Trans context="price for an hour">{hourly}/h</Trans>,
					},
					{
						key: "most",
						label: <Trans>Most it can cost</Trans>,
						value: (
							<strong className="font-semibold">
								{formatCurrency(paid.maxUsd ?? 0)}
							</strong>
						),
					},
				]
			: []),
	].filter(({ value }) => value);

	return (
		<section className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
			<h2 className="font-medium">
				<Trans>Review</Trans>
			</h2>
			<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm">
				{facts.map(({ key, label, value }) => (
					<div key={key} className="contents">
						<dt className="text-muted-foreground">{label}</dt>
						<dd className="break-words">{value}</dd>
					</div>
				))}
			</dl>
			{placeName && (
				<p className="text-muted-foreground text-xs">
					<Trans>
						Anvil sends your code and dataset to {placeName}, then brings back
						the logs, metrics and checkpoints.
					</Trans>
				</p>
			)}
			{paid && <PaidSetupNote />}
			{"command" in draft && (
				<AnvilDisclosure
					label={<Trans>Command</Trans>}
					className="text-muted-foreground text-sm"
				>
					<pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs">
						{[draft.command, ...draft.args].join("\n")}
					</pre>
				</AnvilDisclosure>
			)}
		</section>
	);
}
