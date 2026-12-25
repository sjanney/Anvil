import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { useState } from "react";
import { LuCheck, LuX } from "react-icons/lu";
import { RecordSection } from "renderer/routes/_authenticated/_dashboard/components/RecordSection";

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
		<RecordSection
			title={<Trans>Answers</Trans>}
			className="mt-6 max-w-none space-y-3"
		>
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
				<ToggleGroupItem value="all" className="px-3">
					<Trans>All ({formatNumber(answers.length)})</Trans>
				</ToggleGroupItem>
				<ToggleGroupItem value="wrong" className="px-3">
					<Trans>Wrong ({formatNumber(wrong.length)})</Trans>
				</ToggleGroupItem>
				{cut.length > 0 && (
					<ToggleGroupItem value="cut" className="px-3">
						<Trans>Cut off ({formatNumber(cut.length)})</Trans>
					</ToggleGroupItem>
				)}
			</ToggleGroup>
			<ul className="divide-y divide-border rounded-lg border border-border bg-card">
				{shown.slice(0, limit).map((entry, index) => (
					<li
						// biome-ignore lint/suspicious/noArrayIndexKey: an eval can repeat an example
						key={index}
						className="flex gap-3 px-4 py-3 text-sm"
					>
						{entry.correct ? (
							<LuCheck
								role="img"
								aria-label="✓"
								className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
							/>
						) : (
							<LuX
								role="img"
								aria-label="✗"
								className="mt-0.5 size-4 shrink-0 text-destructive"
							/>
						)}
						<div className="min-w-0 flex-1 select-text space-y-1.5 whitespace-pre-wrap break-words">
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
		</RecordSection>
	);
}
