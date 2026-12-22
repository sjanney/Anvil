import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { Input } from "@superset/ui/input";
import { useState } from "react";
import type { ChatCardChrome } from "../../../../types";
import { examplesQuote } from "../../../../utils/cardQuotes";
import { countLonger, tokenBins } from "../../../../utils/tokenBins";
import { ChatCardFrame } from "../../../ChatCardFrame";
import { ChatCardNotice } from "../../../ChatCardNotice";
import { ChatCardSegments } from "../../../ChatCardSegments";
import { ChatCardTable } from "../../../ChatCardTable";
import { SelectableRow } from "../../../SelectableRow";
import { PAGE_SIZE } from "../../constants";
import type { DatasetFilter, DatasetPage, DatasetQuery } from "../../types";
import { LengthChart } from "../LengthChart";

export function DatasetCardView({
	title,
	chrome,
	file,
	page,
	query,
	onQueryChange,
}: {
	title: string;
	chrome: ChatCardChrome;
	file: string;
	page: DatasetPage;
	query: DatasetQuery;
	onQueryChange: (query: DatasetQuery) => void;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const [view, setView] = useState<"examples" | "length">("examples");
	const [selected, setSelected] = useState<
		ReadonlyMap<number, DatasetPage["rows"][number]>
	>(new Map());
	const { counts, lengths, matched, rows, total } = page;
	const long = countLonger(lengths, query.maxTokens);
	const labels: Record<DatasetFilter, string> = {
		all: t({ message: "All" }),
		duplicate: t({ message: "Duplicate" }),
		empty: t({ message: "Empty answer" }),
		validation: t({ message: "In validation set" }),
		unreadable: t({ message: "Not readable" }),
		long: t({ message: "Too long" }),
	};
	const filters = (
		[
			["all", total],
			["duplicate", counts.duplicate],
			["empty", counts.empty],
			["validation", counts.validation],
			["unreadable", counts.unreadable],
			["long", long],
		] as const
	).filter(
		([filter, count]) =>
			count > 0 || filter === "all" || filter === query.filter,
	);
	const first = query.page * PAGE_SIZE;
	return (
		<ChatCardFrame
			title={title}
			chrome={chrome}
			table={
				<ChatCardTable
					head={[
						t({ message: "Tokens (estimated)" }),
						t({ message: "Examples" }),
					]}
					rows={tokenBins(lengths).bins.map(({ from, to, count }) => [
						`${formatNumber(from)}–${formatNumber(to)}`,
						formatNumber(count),
					])}
				/>
			}
			note={<Plural value={total} one="# example" other="# examples" />}
			actions={
				view === "length" ? (
					<Button
						size="sm"
						variant="ghost"
						disabled={!long}
						onClick={() => {
							setView("examples");
							onQueryChange({ ...query, filter: "long", search: "", page: 0 });
						}}
					>
						<Trans>Show long examples</Trans>
					</Button>
				) : (
					chrome.onQuote && (
						<Button
							size="sm"
							variant="outline"
							disabled={!selected.size}
							onClick={() =>
								chrome.onQuote?.(
									examplesQuote(
										file,
										[...selected.values()].sort((a, b) => a.index - b.index),
									),
								)
							}
						>
							{selected.size ? (
								<Trans>Ask about {formatNumber(selected.size)} selected</Trans>
							) : (
								<Trans>Select rows to ask</Trans>
							)}
						</Button>
					)
				)
			}
		>
			<div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
				<ChatCardSegments
					label={t({ message: "View" })}
					options={[
						{ value: "examples", label: t({ message: "Examples" }) },
						{ value: "length", label: t({ message: "Length" }) },
					]}
					value={view}
					onChange={setView}
				/>
				{view === "examples" && (
					<Input
						type="search"
						aria-label={t({ message: "Search examples" })}
						placeholder={t({ message: "Search examples" })}
						className="h-7 min-w-36 flex-1 text-xs md:text-xs"
						value={query.search}
						onChange={(event) =>
							onQueryChange({ ...query, search: event.target.value, page: 0 })
						}
					/>
				)}
				{view === "examples" && filters.length > 1 && (
					<ChatCardSegments
						label={t({ message: "Show" })}
						options={filters.map(([filter, count]) => ({
							value: filter,
							label: `${labels[filter]} ${formatNumber(count)}`,
						}))}
						value={query.filter}
						onChange={(filter) =>
							onQueryChange({
								...query,
								filter,
								search: filter === "all" ? query.search : "",
								page: 0,
							})
						}
					/>
				)}
			</div>
			{view === "length" ? (
				<LengthChart
					lengths={lengths}
					total={total}
					cutoff={query.maxTokens}
					onCutoffChange={(maxTokens) =>
						onQueryChange({ ...query, maxTokens, page: 0 })
					}
				/>
			) : rows.length ? (
				<ul className="divide-y divide-border border-border border-t">
					{rows.map((row) => (
						<SelectableRow
							key={row.index}
							label={
								row.turns.find(({ content }) => content.trim())?.content ?? "–"
							}
							note={[
								...row.issues.map((issue) => labels[issue]),
								...(row.tokens > query.maxTokens ? [labels.long] : []),
							].join(", ")}
							isSelected={selected.has(row.index)}
							onSelect={(isSelected) => {
								const next = new Map(selected);
								if (isSelected) next.set(row.index, row);
								else next.delete(row.index);
								setSelected(next);
							}}
						>
							{row.turns.map(({ role, content }, index) => (
								<div
									// biome-ignore lint/suspicious/noArrayIndexKey: turns do not move
									key={index}
									className="mb-1.5 max-h-60 overflow-y-auto"
								>
									<span className="text-muted-foreground">{role}</span>
									<p className="whitespace-pre-wrap break-words">
										{content || "–"}
									</p>
								</div>
							))}
							<p className="text-muted-foreground">
								{row.tokens > query.maxTokens ? (
									<Trans>
										About {formatNumber(row.tokens)} tokens. The last{" "}
										{formatNumber(row.tokens - query.maxTokens)} are cut off.
									</Trans>
								) : (
									<Plural
										value={row.tokens}
										one="About # token"
										other="About # tokens"
									/>
								)}
							</p>
						</SelectableRow>
					))}
				</ul>
			) : (
				<ChatCardNotice>
					<Trans>No examples match.</Trans>
				</ChatCardNotice>
			)}
			{view === "examples" && matched > PAGE_SIZE && (
				<div className="flex items-center gap-1 border-border border-t py-1 pr-1.5 pl-3 text-muted-foreground text-xs">
					<span className="mr-auto tabular-nums">
						<Trans>
							{formatNumber(first + 1)}–{formatNumber(first + rows.length)} of{" "}
							{formatNumber(matched)}
						</Trans>
					</span>
					<Button
						size="sm"
						variant="ghost"
						disabled={query.page === 0}
						onClick={() => onQueryChange({ ...query, page: query.page - 1 })}
					>
						<Trans>Previous</Trans>
					</Button>
					<Button
						size="sm"
						variant="ghost"
						disabled={first + PAGE_SIZE >= matched}
						onClick={() => onQueryChange({ ...query, page: query.page + 1 })}
					>
						<Trans>Next</Trans>
					</Button>
				</div>
			)}
		</ChatCardFrame>
	);
}
