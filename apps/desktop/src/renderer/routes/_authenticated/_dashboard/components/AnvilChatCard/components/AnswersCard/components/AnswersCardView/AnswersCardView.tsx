import type { AnswerChange } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { Button } from "@superset/ui/button";
import { useState } from "react";
import type { ChatCardChrome } from "../../../../types";
import type { ComparedAnswer } from "../../../../utils/answerChanges";
import { answersQuote } from "../../../../utils/cardQuotes";
import { ChatCardFrame } from "../../../ChatCardFrame";
import { ChatCardNotice } from "../../../ChatCardNotice";
import { ChatCardSegments } from "../../../ChatCardSegments";
import { SelectableRow } from "../../../SelectableRow";

const PAGE = 8;

type Filter = AnswerChange | "all";

export function AnswersCardView({
	title,
	chrome,
	runId,
	beforeName,
	afterName,
	answers,
	initialFilter,
	onOpenRun,
	onFindExamples,
}: {
	title: string;
	chrome: ChatCardChrome;
	runId: string;
	beforeName: string;
	afterName: string;
	answers: readonly ComparedAnswer[];
	initialFilter?: Filter | undefined;
	onOpenRun: () => void;
	/** Absent where the training data is not known. */
	onFindExamples?: ((prompt: string) => void) | undefined;
}) {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const count = (change: AnswerChange) =>
		answers.filter((answer) => answer.change === change).length;
	const [filter, setFilter] = useState<Filter>(
		initialFilter ?? (count("worse") > 0 ? "worse" : "all"),
	);
	const [limit, setLimit] = useState(PAGE);
	const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
	const labels: Record<AnswerChange, string> = {
		worse: t({ message: "Worse", context: "answer compared with before" }),
		better: t({ message: "Better", context: "answer compared with before" }),
		same: t({ message: "Same", context: "answer compared with before" }),
	};
	const shown = [...answers.entries()].filter(
		([, { change }]) => filter === "all" || change === filter,
	);
	return (
		<ChatCardFrame
			title={title}
			chrome={chrome}
			actions={
				<>
					<Button size="sm" variant="ghost" onClick={onOpenRun}>
						<Trans>Open run</Trans>
					</Button>
					{chrome.onQuote && (
						<Button
							size="sm"
							variant="outline"
							disabled={!selected.size}
							onClick={() =>
								chrome.onQuote?.(
									answersQuote(
										runId,
										answers.filter((_, index) => selected.has(index)),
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
					)}
				</>
			}
		>
			<div className="px-3 py-2.5">
				<ChatCardSegments<Filter>
					label={t({ message: "Show" })}
					options={[
						...(["worse", "better", "same"] as const).map((change) => ({
							value: change,
							label: `${labels[change]} ${formatNumber(count(change))}`,
						})),
						{
							value: "all",
							label: `${t({ message: "All" })} ${formatNumber(answers.length)}`,
						},
					]}
					value={filter}
					onChange={(next) => {
						setFilter(next);
						setLimit(PAGE);
					}}
				/>
			</div>
			{shown.length ? (
				<ul className="divide-y divide-border border-border border-t">
					{shown.slice(0, limit).map(([index, answer]) => (
						<SelectableRow
							key={index}
							label={answer.prompt}
							note={filter === "all" ? labels[answer.change] : undefined}
							isSelected={selected.has(index)}
							onSelect={(isSelected) => {
								const next = new Set(selected);
								if (isSelected) next.add(index);
								else next.delete(index);
								setSelected(next);
							}}
						>
							<dl className="grid gap-x-4 gap-y-2 @min-[480px]:grid-cols-2">
								<div className="min-w-0">
									<dt className="truncate text-muted-foreground text-xs">
										{beforeName}
									</dt>
									<dd className="whitespace-pre-wrap break-words">
										{answer.before || "–"}
									</dd>
								</div>
								<div className="min-w-0">
									<dt className="truncate text-muted-foreground text-xs">
										{afterName}
									</dt>
									<dd className="whitespace-pre-wrap break-words">
										{answer.after || "–"}
									</dd>
								</div>
							</dl>
							{!answer.isCorrect && (
								<p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground">
									<Trans>Expected: {answer.expected}</Trans>
								</p>
							)}
							{onFindExamples && (
								<Button
									size="sm"
									variant="link"
									className="mt-1 h-7 px-0 text-link"
									onClick={() => onFindExamples(answer.prompt)}
								>
									<Trans>Find similar training examples</Trans>
								</Button>
							)}
						</SelectableRow>
					))}
				</ul>
			) : (
				<ChatCardNotice>
					<Trans>No answers here.</Trans>
				</ChatCardNotice>
			)}
			{shown.length > limit && (
				<div className="border-border border-t px-1.5 py-1">
					<Button
						size="sm"
						variant="ghost"
						onClick={() => setLimit(limit + PAGE)}
					>
						<Trans>Show more</Trans>
					</Button>
				</div>
			)}
		</ChatCardFrame>
	);
}
