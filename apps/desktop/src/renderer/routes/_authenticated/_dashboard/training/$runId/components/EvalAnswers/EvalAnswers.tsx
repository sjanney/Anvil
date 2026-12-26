import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { useState } from "react";
import { LuCheck, LuX } from "react-icons/lu";

const PAGE = 20;

export interface EvalAnswer {
	prompt: string;
	expected: string;
	answer: string;
	correct: boolean;
	/** The answer reached the length limit. */
	cut?: boolean;
}

export function EvalAnswers({ answers }: { answers: EvalAnswer[] }) {
	const { formatNumber } = useFormat();
	const [filter, setFilter] = useState<"all" | "wrong" | "cut">("all");
	const [limit, setLimit] = useState(PAGE);
	const wrong = answers.filter(({ correct }) => !correct);
	const cut = answers.filter((entry) => entry.cut);
	const shown = { all: answers, wrong, cut }[filter];
	return (
		<section className="space-y-2.5">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="font-medium text-[13px]">
					<Trans>Answers</Trans>
				</h3>
				<ToggleGroup
					type="single"
					size="sm"
					variant="outline"
					value={filter}
					onValueChange={(value) => {
						if (value === "all" || value === "wrong" || value === "cut")
							setFilter(value);
					}}
				>
					<ToggleGroupItem value="all" className="h-7 px-2.5 text-xs">
						<Trans>All ({formatNumber(answers.length)})</Trans>
					</ToggleGroupItem>
					<ToggleGroupItem value="wrong" className="h-7 px-2.5 text-xs">
						<Trans>Wrong ({formatNumber(wrong.length)})</Trans>
					</ToggleGroupItem>
					{cut.length > 0 && (
						<ToggleGroupItem value="cut" className="h-7 px-2.5 text-xs">
							<Trans>Cut off ({formatNumber(cut.length)})</Trans>
						</ToggleGroupItem>
					)}
				</ToggleGroup>
			</div>
			<ul className="divide-y divide-border rounded-lg border border-border">
				{shown.slice(0, limit).map((entry, index) => (
					<li
						// biome-ignore lint/suspicious/noArrayIndexKey: an eval can repeat an example
						key={index}
						className="flex gap-2.5 px-3.5 py-2.5 text-[13px]"
					>
						{entry.correct ? (
							<LuCheck
								role="img"
								aria-label="✓"
								className="mt-0.5 size-3.5 shrink-0 text-[var(--anvil-good)]"
							/>
						) : (
							<LuX
								role="img"
								aria-label="✗"
								className="mt-0.5 size-3.5 shrink-0 text-destructive"
							/>
						)}
						<div className="min-w-0 flex-1 select-text space-y-1 whitespace-pre-wrap break-words">
							<p className="line-clamp-4 text-muted-foreground">
								{entry.prompt}
							</p>
							<p>{entry.answer || "—"}</p>
							{entry.cut && (
								<p className="text-muted-foreground">
									<Trans>The answer stopped at the length limit.</Trans>
								</p>
							)}
							{!entry.correct && (
								<p className="text-muted-foreground">
									<Trans>Expected: {entry.expected}</Trans>
								</p>
							)}
						</div>
					</li>
				))}
			</ul>
			{shown.length > limit && (
				<Button
					type="button"
					size="sm"
					variant="outline"
					onClick={() => setLimit(limit + PAGE)}
				>
					<Trans>Show more</Trans>
				</Button>
			)}
		</section>
	);
}
