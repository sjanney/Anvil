import { LORA_RANKS, type LoraShape, loraRankEffect } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { type ReactNode, useState } from "react";
import { AnvilChatCard } from "renderer/routes/_authenticated/_dashboard/components/AnvilChatCard";
import { useFormatBytes } from "renderer/routes/_authenticated/_dashboard/hooks/useFormatBytes";

export function LoraRankCardView({
	model,
	shape,
	suggestedRank,
	onPrompt,
}: {
	model: string;
	shape: LoraShape;
	suggestedRank: number;
	/** Puts text in the composer. The person sends it. */
	onPrompt?: (prompt: string) => void;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const formatBytes = useFormatBytes();
	const [rank, setRank] = useState(suggestedRank);
	const ranks = [...new Set([...LORA_RANKS, suggestedRank])].sort(
		(a, b) => a - b,
	);
	const { trainedValues, share, adapterBytes } = loraRankEffect(shape, rank);
	const largest = loraRankEffect(shape, ranks.at(-1) ?? rank);
	const compact = (value: number) =>
		formatNumber(value, { notation: "compact", maximumSignificantDigits: 3 });
	const percent = formatNumber(share, {
		style: "percent",
		maximumSignificantDigits: 2,
	});
	const facts: { key: string; label: ReactNode; value: string }[] = [
		{
			key: "values",
			label: <Trans>Values to train</Trans>,
			value: compact(trainedValues),
		},
		{
			key: "share",
			label: <Trans>Share of the model</Trans>,
			value: percent,
		},
		{
			key: "size",
			label: <Trans>Size of the adapter</Trans>,
			value: formatBytes(adapterBytes),
		},
	];
	return (
		<AnvilChatCard
			title={<Trans>What LoRA rank changes</Trans>}
			subject={model}
			choice={<Trans>Use rank {rank}</Trans>}
			note={
				<Trans>
					A higher rank can learn more, but it also memorizes a small dataset
					more easily. Only a run shows which one is best.
				</Trans>
			}
			onChoose={
				onPrompt && (() => onPrompt(`Use LoRA rank ${rank} for ${model}.`))
			}
			onAsk={
				onPrompt &&
				(() =>
					onPrompt(
						`About LoRA rank ${rank} for ${model} (${trainedValues} values to train, ${(share * 100).toPrecision(2)}% of the model's own, adapter of ${Math.round(adapterBytes / 1e6)} MB): `,
					))
			}
		>
			<ToggleGroup
				type="single"
				size="sm"
				variant="outline"
				aria-label={t`LoRA rank`}
				value={String(rank)}
				// A second click on the same rank would clear it.
				onValueChange={(value) => value && setRank(Number(value))}
			>
				{ranks.map((option) => (
					<ToggleGroupItem
						key={option}
						value={String(option)}
						className="px-3 tabular-nums"
					>
						{option}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<div aria-hidden className="h-2 overflow-hidden rounded-sm bg-muted">
				<div
					className="h-full origin-left bg-[var(--anvil-ink-blue)] motion-safe:transition-transform motion-safe:duration-200"
					style={{
						transform: `scaleX(${trainedValues / largest.trainedValues})`,
					}}
				/>
			</div>
			<dl
				aria-live="polite"
				className="grid grid-cols-1 gap-x-6 gap-y-2 text-xs @min-[380px]:grid-cols-3"
			>
				{facts.map(({ key, label, value }) => (
					<div key={key} className="min-w-0">
						<dt className="text-muted-foreground">{label}</dt>
						<dd className="font-medium text-base tabular-nums">{value}</dd>
					</div>
				))}
			</dl>
		</AnvilChatCard>
	);
}
