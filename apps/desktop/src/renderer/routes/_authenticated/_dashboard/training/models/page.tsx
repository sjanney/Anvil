import { createFileRoute } from "@tanstack/react-router";
import { MODEL_PROVIDERS } from "../components/ModelProviders";
import {
	MODEL_TABS,
	ModelsWorkbench,
	type ModelTab,
} from "./components/ModelsWorkbench";

const text = (value: unknown) =>
	typeof value === "string" && value.trim() ? value.trim() : undefined;

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/models/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): { q?: string; provider?: string; tab?: ModelTab; id?: string } => ({
		tab: MODEL_TABS.find((tab) => tab === search.tab),
		id: text(search.id),
		q: text(search.q)?.slice(0, 120),
		provider: MODEL_PROVIDERS.find(({ author }) => author === search.provider)
			?.author,
	}),
	component: TrainingModelsPage,
});

function TrainingModelsPage() {
	const { q, provider, tab = "models", id } = Route.useSearch();
	return (
		<ModelsWorkbench
			key={`${q ?? ""}:${provider ?? ""}`}
			tab={tab}
			id={id}
			query={q}
			provider={provider}
		/>
	);
}
