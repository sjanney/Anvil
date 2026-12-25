import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { LoraRankCardView } from "./components/LoraRankCardView";

/** Reads the model on this machine again, so that the card can show any rank. */
export function LoraRankCard({
	model,
	rank,
	fallback,
	onPrompt,
}: {
	model: string;
	/** The rank that the agent suggested. */
	rank: number;
	/** Shown when this machine does not have the model. */
	fallback: ReactNode;
	onPrompt?: (prompt: string) => void;
}) {
	const { activeHostUrl, client } = useAnvilHost();
	const { data } = useQuery({
		queryKey: ["anvil-lora-shape", activeHostUrl, model],
		queryFn: () =>
			client?.anvilRuns.loraShape.query({ id: model }) ?? Promise.resolve(null),
		enabled: !!client,
		staleTime: Number.POSITIVE_INFINITY,
		retry: false,
	});
	if (!data) return fallback;
	return (
		<LoraRankCardView
			model={model}
			shape={data}
			suggestedRank={rank}
			onPrompt={onPrompt}
		/>
	);
}
