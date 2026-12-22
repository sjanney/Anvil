import { useEffect, useState } from "react";
import { useTrainingCompute } from "../../../hooks/useTrainingCompute";
import { MODEL_PROVIDERS } from "../../components/ModelProviders";
import { fitParameters } from "../../utils/fitParameters";
import { type HubTask, useHubCatalog } from "../useHubCatalog";

export type HubSort = "downloads" | "trendingScore" | "likes";

const TYPING_MS = 250;

/** The Hugging Face catalog with the search text and filters that a person sets. */
export function useHubSearch({
	kind,
	initialQuery = "",
	initialProvider,
	enabled = true,
}: {
	kind: "models" | "datasets";
	initialQuery?: string;
	initialProvider?: string;
	enabled?: boolean;
}) {
	const { data: compute } = useTrainingCompute({ enabled: kind === "models" });
	const fits = fitParameters(compute);
	const [text, setText] = useState(initialQuery);
	const [query, setQuery] = useState(initialQuery);
	const [sort, setSort] = useState<HubSort>("downloads");
	const [chosenTask, setTask] = useState<HubTask | "all">();
	const [author, setAuthor] = useState(initialProvider);
	const [chosenSize, setSize] = useState<string>();
	const provider = MODEL_PROVIDERS.find((entry) => entry.author === author);
	// A search or a provider asks for certain models, so nothing is left out.
	const isOpenSearch = !query && !provider;
	const task = chosenTask ?? (isOpenSearch ? "text-generation" : "all");
	const size = chosenSize ?? (fits !== null && isOpenSearch ? "fits" : "any");

	useEffect(() => {
		const timer = setTimeout(() => setQuery(text.trim()), TYPING_MS);
		return () => clearTimeout(timer);
	}, [text]);

	const catalog = useHubCatalog({
		kind,
		query: query || provider?.search,
		sort,
		task: kind === "datasets" || task === "all" ? undefined : task,
		author: provider?.author,
		maxParameters:
			size === "fits"
				? (fits ?? undefined)
				: size === "any"
					? undefined
					: Number(size),
		enabled,
	});
	return {
		catalog,
		text,
		setText,
		query,
		provider,
		toggleProvider: (next: string) =>
			setAuthor(next === author ? undefined : next),
		filters: {
			task,
			size,
			sort,
			canFit: fits !== null,
			setTask,
			setSize,
			setSort,
		},
	};
}

export type HubSearch = ReturnType<typeof useHubSearch>;
