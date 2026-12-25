import { errorMessage } from "@superset/i18n/errors";
import { useState } from "react";
import type { TestModel } from "../../../hooks/useTestModels";
import type { PlaygroundResult } from "../../components/PlaygroundResults";

/** The most earlier questions that the host takes. */
const MAX_HISTORY = 50;

interface Turn {
	prompt: string;
	results: PlaygroundResult[];
}

type Ask = (
	model: TestModel,
	question: { prompt: string; history: { prompt: string; answer: string }[] },
	/** Shows each new part of the answer while the model writes it. */
	onText: (text: string) => void,
) => Promise<Omit<PlaygroundResult, "model">>;

/** Questions to one or two models. Each model sees only its own earlier answers. */
export function useConversation(models: TestModel[]) {
	const key = models.map((model) => model.key).join("\n");
	const [saved, setSaved] = useState<{
		key: string;
		turns: Turn[];
		pending: TestModel | null;
		/** What the pending model wrote so far. */
		live: string;
	}>({ key, turns: [], pending: null, live: "" });
	// Another choice of models starts over with the next question.
	const isSame = saved.key === key;

	/** Says if a model answered. */
	async function send(prompt: string, ask: Ask) {
		const earlier = isSame ? saved.turns : [];
		const results: PlaygroundResult[] = [];
		const show = (pending: TestModel | null) =>
			setSaved({
				key,
				turns: [...earlier, { prompt, results: [...results] }],
				pending,
				live: "",
			});
		for (const model of models) {
			show(model);
			const history = earlier
				.flatMap((turn) => {
					const answer = turn.results.find(
						(result) => result.model.key === model.key,
					)?.text;
					return answer === undefined ? [] : [{ prompt: turn.prompt, answer }];
				})
				.slice(-MAX_HISTORY);
			try {
				results.push({
					model,
					...(await ask(model, { prompt, history }, (text) =>
						setSaved((now) => ({ ...now, live: now.live + text })),
					)),
				});
			} catch (failure) {
				results.push({ model, error: errorMessage(failure) });
			}
		}
		show(null);
		return results.some((result) => result.text !== undefined);
	}

	return {
		turns: saved.turns,
		pending: saved.pending,
		live: saved.live,
		/** The next question continues these turns. */
		continues: isSame && saved.turns.length > 0,
		send,
		startOver: () => setSaved({ key, turns: [], pending: null, live: "" }),
	};
}
