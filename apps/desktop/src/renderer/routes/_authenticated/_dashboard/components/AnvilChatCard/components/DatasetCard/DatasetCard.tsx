import type { DatasetCard as DatasetCardData } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useDebouncedValue } from "renderer/hooks/useDebouncedValue";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import type { ChatCardChrome } from "../../types";
import { ChatCardFrame } from "../ChatCardFrame";
import { ChatCardNotice } from "../ChatCardNotice";
import { DatasetCardView } from "./components/DatasetCardView";
import { DEFAULT_MAX_TOKENS, PAGE_SIZE } from "./constants";
import type { DatasetQuery } from "./types";

const SEARCH_DELAY_MS = 150;

export function DatasetCard({
	card,
	chrome,
	workspaceId,
}: {
	card: DatasetCardData;
	chrome: ChatCardChrome;
	workspaceId?: string | undefined;
}) {
	const { t } = useLingui();
	const { activeHostUrl, client } = useAnvilHost();
	const [query, setQuery] = useState<DatasetQuery>({
		filter: "all",
		search: card.search ?? "",
		maxTokens: card.max_tokens ?? DEFAULT_MAX_TOKENS,
		page: 0,
	});
	const search = useDebouncedValue(query.search, SEARCH_DELAY_MS);
	const input = {
		workspaceId: workspaceId ?? "",
		file: card.file,
		validation: card.validation,
		filter: query.filter === "all" ? undefined : query.filter,
		// The cutoff changes the rows only while they are filtered by it.
		maxTokens: query.filter === "long" ? query.maxTokens : DEFAULT_MAX_TOKENS,
		search,
		offset: query.page * PAGE_SIZE,
		limit: PAGE_SIZE,
	};
	const dataset = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "dataset", input],
		queryFn: () => client?.anvilRuns.datasetFile.query(input) ?? null,
		enabled: !!client && !!workspaceId,
		placeholderData: keepPreviousData,
		retry: false,
	});
	const title =
		card.title ?? card.file.split("/").at(-1) ?? t({ message: "Dataset" });
	if (!dataset.data)
		return (
			<ChatCardFrame title={title} chrome={chrome}>
				<ChatCardNotice>
					{dataset.isError
						? errorMessage(dataset.error)
						: !workspaceId &&
							t({ message: "Open this chat in a project to see its data." })}
				</ChatCardNotice>
			</ChatCardFrame>
		);
	return (
		<DatasetCardView
			title={title}
			chrome={chrome}
			file={card.file}
			page={dataset.data}
			query={query}
			onQueryChange={setQuery}
		/>
	);
}
