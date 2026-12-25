import { compareAnswers } from "@anvil/core";
import { useQueries } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import type { RunRecord } from "../../../types";
import { distinctNames } from "../../../utils/distinctNames";
import { AnswerDifferencesView } from "./components/AnswerDifferencesView";

/** Two finished evaluations: which examples only one of the models got right. */
export function AnswerDifferences({ runs }: { runs: RunRecord[] }) {
	const { activeHostUrl, client } = useAnvilHost();
	const isPair =
		runs.length === 2 &&
		runs.every(
			({ configuration, finishedAt }) =>
				configuration?.recipe === "evaluation" && finishedAt !== null,
		);
	const answers = useQueries({
		queries: (isPair ? runs : []).map(({ id, status }) => ({
			queryKey: ["anvil-training", activeHostUrl, "answers", id, status],
			queryFn: () => client?.anvilRuns.answers.query({ id }) ?? [],
			enabled: !!client,
		})),
	});
	const [first, second] = answers.map(({ data }) => data);
	if (!first?.length || !second?.length) return null;
	const [firstName = "", secondName = ""] = distinctNames(
		runs.map(({ spec }) => spec.name),
	);
	return (
		<AnswerDifferencesView
			comparison={compareAnswers(first, second)}
			firstName={firstName}
			secondName={secondName}
		/>
	);
}
