import type { AnswersCard as AnswersCardData } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueries } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useAnvilRuns } from "../../../../hooks/useAnvilRuns";
import type { ChatCardChrome } from "../../types";
import { compareAnswers, topicWord } from "../../utils/answerChanges";
import { ChatCardFrame } from "../ChatCardFrame";
import { ChatCardNotice } from "../ChatCardNotice";
import { AnswersCardView } from "./components/AnswersCardView";

export function AnswersCard({
	card,
	chrome,
}: {
	card: AnswersCardData;
	chrome: ChatCardChrome;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { activeHostUrl, client } = useAnvilHost();
	const { runs } = useAnvilRuns([card.against, card.run]);
	const [before, after] = useQueries({
		queries: [card.against, card.run].map((id) => ({
			queryKey: ["anvil-training", activeHostUrl, "answers", id],
			queryFn: () => client?.anvilRuns.answers.query({ id }) ?? [],
			enabled: !!client,
			retry: false,
		})),
	});
	const answers = useMemo(
		() => compareAnswers(before?.data ?? [], after?.data ?? []),
		[before?.data, after?.data],
	);
	const title = card.title ?? t({ message: "Changed answers" });
	const isLoading = before?.isPending || after?.isPending;
	if (isLoading || !answers.length)
		return (
			<ChatCardFrame title={title} chrome={chrome}>
				<ChatCardNotice>
					{!isLoading && (
						<Trans>These two runs have no answers to the same questions.</Trans>
					)}
				</ChatCardNotice>
			</ChatCardFrame>
		);
	const nameOf = (id: string) => runs.find((run) => run.id === id)?.spec.name;
	const { dataset } = card;
	return (
		<AnswersCardView
			title={title}
			chrome={chrome}
			runId={card.run}
			beforeName={nameOf(card.against) ?? t({ message: "Before" })}
			afterName={nameOf(card.run) ?? t({ message: "After" })}
			answers={answers}
			initialFilter={card.show}
			onOpenRun={() =>
				navigate({ to: "/training/$runId", params: { runId: card.run } })
			}
			onFindExamples={
				dataset && chrome.onOpenCard
					? (prompt) =>
							chrome.onOpenCard?.({
								card: "dataset",
								file: dataset,
								search: topicWord(prompt),
							})
					: undefined
			}
		/>
	);
}
