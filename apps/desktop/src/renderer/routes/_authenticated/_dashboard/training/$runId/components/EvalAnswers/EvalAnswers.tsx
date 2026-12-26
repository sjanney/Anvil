import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { cn } from "@superset/ui/utils";
import { useState } from "react";
import { LuCheck, LuX } from "react-icons/lu";
import { PaneSection } from "../../../components/PaneSection";
import { CHOICE, CHOICE_GROUP, ROW_RULE } from "../../../constants";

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
		<PaneSection
			flush
			title={<Trans>Answers</Trans>}
			actions={
				<ToggleGroup
					type="single"
					className={CHOICE_GROUP}
					value={filter}
					onValueChange={(value) => {
						if (value === "all" || value === "wrong" || value === "cut")
							setFilter(value);
					}}
				>
					<ToggleGroupItem value="all" className={CHOICE}>
						<Trans>All ({formatNumber(answers.length)})</Trans>
					</ToggleGroupItem>
					<ToggleGroupItem value="wrong" className={CHOICE}>
						<Trans>Wrong ({formatNumber(wrong.length)})</Trans>
					</ToggleGroupItem>
					{cut.length > 0 && (
						<ToggleGroupItem value="cut" className={CHOICE}>
							<Trans>Cut off ({formatNumber(cut.length)})</Trans>
						</ToggleGroupItem>
					)}
				</ToggleGroup>
			}
		>
			<ul>
				{shown.slice(0, limit).map((entry, index) => (
					<li
						// biome-ignore lint/suspicious/noArrayIndexKey: an eval can repeat an example
						key={index}
						className={cn(ROW_RULE, "flex gap-2.5 px-3 py-2.5 text-[13px]")}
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
					size="xs"
					variant="outline"
					className="m-3"
					onClick={() => setLimit(limit + PAGE)}
				>
					<Trans>Show more</Trans>
				</Button>
			)}
		</PaneSection>
	);
}
