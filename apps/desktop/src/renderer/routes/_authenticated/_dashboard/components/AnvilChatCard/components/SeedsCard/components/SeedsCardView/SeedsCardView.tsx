import { compareCandidates } from "@anvil/core";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import { LuCheck, LuCircleHelp } from "react-icons/lu";
import { RUN_COLORS } from "../../../../../../training/components/RunProgressChart";
import {
	alignedMetricFormat,
	metricLabel,
} from "../../../../../../training/utils/runMetrics";
import type { ChatCardChrome } from "../../../../types";
import { seedsQuote } from "../../../../utils/cardQuotes";
import type { SeedGroup } from "../../../../utils/seedGroups";
import { ChatCardFrame } from "../../../ChatCardFrame";
import { ChatCardSegments } from "../../../ChatCardSegments";
import { ChatCardTable } from "../../../ChatCardTable";

export function SeedsCardView({
	title,
	chrome,
	metric,
	direction,
	groups,
	onOpenRun,
}: {
	title?: string | undefined;
	chrome: ChatCardChrome;
	metric: string;
	direction: "min" | "max";
	/** Best first. */
	groups: readonly SeedGroup[];
	onOpenRun: (runId: string) => void;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const [chosen, setChosen] = useState("1");
	const [best, ...others] = groups;
	const other = groups[Number(chosen)] ?? others[0];
	const number = (value: number) =>
		formatNumber(value, alignedMetricFormat(metric, value));

	const values = groups.flatMap((group) =>
		group.values.map(({ value }) => value),
	);
	const low = Math.min(...values);
	const high = Math.max(...values);
	const span = high - low || Math.abs(high) || 1;
	const place = (value: number) => 6 + ((value - low) / span) * 88;

	const verdict =
		best && other
			? compareCandidates(best.candidate, other.candidate, direction)
			: null;
	const needsSeeds =
		(best?.candidate.seeds ?? 0) < 2 || (other?.candidate.seeds ?? 0) < 2;
	const range = ({ candidate }: SeedGroup) =>
		[candidate.best, candidate.worst].toSorted((a, b) => a - b) as [
			number,
			number,
		];
	const overlap =
		best && other
			? {
					from: Math.max(range(best)[0], range(other)[0]),
					to: Math.min(range(best)[1], range(other)[1]),
				}
			: null;
	const runCount = values.length;
	const maxSeeds = Math.max(...groups.map((group) => group.values.length));

	return (
		<ChatCardFrame
			title={title ?? t({ message: `${metricLabel(metric)} by seed` })}
			chrome={chrome}
			table={
				<ChatCardTable
					head={[
						t({ message: "Setup", context: "training configuration" }),
						...Array.from(
							{ length: maxSeeds },
							(_, index) =>
								`${t({ message: "Run" })} ${formatNumber(index + 1)}`,
						),
						t({ message: "Mean" }),
					]}
					rows={groups.map((group) => [
						group.name,
						...Array.from({ length: maxSeeds }, (_, index) => {
							const entry = group.values[index];
							return entry ? number(entry.value) : "–";
						}),
						number(group.candidate.mean),
					])}
				/>
			}
			note={
				<>
					<Plural
						value={runCount}
						one="From # recorded run"
						other="From # recorded runs"
					/>
					{". "}
					{direction === "min" ? (
						<Trans>Lower is better.</Trans>
					) : (
						<Trans>Higher is better.</Trans>
					)}
				</>
			}
			actions={
				chrome.onQuote && (
					<Button
						size="sm"
						variant="outline"
						onClick={() => chrome.onQuote?.(seedsQuote(metric, groups))}
					>
						<Trans>Ask about this</Trans>
					</Button>
				)
			}
		>
			<div className="space-y-2.5 px-3 pt-2.5 pb-3">
				{best && others.length > 1 && (
					<div className="flex flex-wrap items-center gap-2 text-muted-foreground text-xs">
						<Trans>Compare {best.name} with</Trans>
						<ChatCardSegments
							label={t({ message: `Compare ${best.name} with` })}
							options={others.map(({ name }, index) => ({
								value: String(index + 1),
								label: name,
							}))}
							value={chosen}
							onChange={setChosen}
						/>
					</div>
				)}
				<ul>
					{groups.map((group, index) => {
						const isCompared = group === best || group === other;
						const [from, to] = range(group);
						const color = RUN_COLORS[index % RUN_COLORS.length];
						return (
							<li
								key={group.candidate.runIds[0]}
								className={cn(
									"flex h-8 items-center gap-3 text-xs",
									!isCompared && "opacity-45",
								)}
							>
								<span className="w-28 shrink-0 truncate" title={group.name}>
									{group.name}
								</span>
								<span className="relative h-full min-w-0 flex-1 border-border border-x">
									{isCompared && overlap && overlap.from <= overlap.to && (
										<span
											aria-hidden
											className="absolute inset-y-0 bg-warning/20"
											style={{
												left: `calc(${place(overlap.from)}% - 6px)`,
												right: `calc(${100 - place(overlap.to)}% - 6px)`,
											}}
										/>
									)}
									<span
										aria-hidden
										className="absolute top-1/2 h-0.5 -translate-y-1/2 opacity-50"
										style={{
											left: `${place(from)}%`,
											right: `${100 - place(to)}%`,
											backgroundColor: color,
										}}
									/>
									{group.values.map(({ runId, seed, value }) => {
										const label =
											seed === null
												? number(value)
												: t({
														message: `Seed ${formatNumber(seed)}: ${number(value)}`,
													});
										return (
											<button
												key={runId}
												type="button"
												aria-label={label}
												title={label}
												onClick={() => onOpenRun(runId)}
												className="group absolute top-1/2 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
												style={{ left: `${place(value)}%` }}
											>
												<span
													className="size-2.5 rounded-full ring-2 ring-card transition-transform group-hover:scale-125"
													style={{ backgroundColor: color }}
												/>
											</button>
										);
									})}
								</span>
								<span className="w-14 shrink-0 text-right font-medium tabular-nums">
									{number(group.candidate.mean)}
								</span>
							</li>
						);
					})}
				</ul>
				<div
					aria-hidden
					className="flex gap-3 text-muted-foreground text-xs tabular-nums"
				>
					<span className="w-28 shrink-0" />
					<span className="relative h-4 min-w-0 flex-1">
						{[...new Set([low, high])].map((value) => (
							<span
								key={value}
								className="absolute -translate-x-1/2"
								style={{ left: `${place(value)}%` }}
							>
								{number(value)}
							</span>
						))}
					</span>
					<span className="w-14 shrink-0 text-right">
						<Trans>Mean</Trans>
					</span>
				</div>
				{best && other && (
					<p aria-live="polite" className="flex items-start gap-2">
						{verdict === "better" ? (
							<LuCheck
								aria-hidden
								className="mt-0.5 size-4 shrink-0 text-success"
							/>
						) : (
							<LuCircleHelp
								aria-hidden
								className="mt-0.5 size-4 shrink-0 text-warning"
							/>
						)}
						{verdict === "better" ? (
							<Trans>
								Better. Every {best.name} seed beat every {other.name} seed.
							</Trans>
						) : needsSeeds ? (
							<Trans>
								Unproven. Each setup needs 2 or more seeds to be sure.
							</Trans>
						) : (
							<Trans>
								Unproven. The results of {best.name} and {other.name} overlap.
							</Trans>
						)}
					</p>
				)}
			</div>
		</ChatCardFrame>
	);
}
