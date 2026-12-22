import { Trans } from "@lingui/react/macro";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@superset/ui/tabs";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { HubBrowser } from "../components/HubBrowser";
import { MODEL_PROVIDERS } from "../components/ModelProviders";
import { TrainingWorkspace } from "../components/TrainingWorkspace";
import { useStartTrainingChat } from "../hooks/useStartTrainingChat";
import { BASE_MODEL_PROMPT } from "../utils/runPrompts";
import { DownloadedModels } from "./components/DownloadedModels";

const TABS = ["models", "datasets", "downloaded"] as const;

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/models/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): {
		q?: string;
		provider?: string;
		tab?: (typeof TABS)[number];
	} => ({
		tab: TABS.find((tab) => tab === search.tab),
		q: typeof search.q === "string" ? search.q.trim().slice(0, 120) : undefined,
		provider: MODEL_PROVIDERS.find(({ author }) => author === search.provider)
			?.author,
	}),
	component: TrainingModelsPage,
});

function TrainingModelsPage() {
	const { q, provider, tab = "models" } = Route.useSearch();
	const navigate = useNavigate();
	const startChat = useStartTrainingChat();
	return (
		<TrainingWorkspace>
			<AnvilSectionIntro
				title={<Trans>Models</Trans>}
				description={
					<Trans>
						Pick an open model as your base, then train it on your data in a
						chat.
					</Trans>
				}
			/>
			<Tabs
				value={tab}
				onValueChange={(value) =>
					navigate({
						to: "/training/models",
						search: { q, provider, tab: TABS.find((entry) => entry === value) },
						replace: true,
					})
				}
			>
				<TabsList>
					<TabsTrigger value="models">
						<Trans>Models</Trans>
					</TabsTrigger>
					<TabsTrigger value="datasets">
						<Trans>Datasets</Trans>
					</TabsTrigger>
					<TabsTrigger value="downloaded">
						<Trans>On this machine</Trans>
					</TabsTrigger>
				</TabsList>
				<TabsContent value="models" className="mt-4">
					<HubBrowser
						key={`${q ?? ""}:${provider ?? ""}`}
						kind="models"
						initialQuery={q}
						initialProvider={provider}
						selectLabel={<Trans>Use as base</Trans>}
						onSelect={(id) => startChat(BASE_MODEL_PROMPT, id)}
						showPlayground
					/>
				</TabsContent>
				<TabsContent value="datasets" className="mt-4">
					<HubBrowser
						kind="datasets"
						selectLabel={<Trans>Use this dataset</Trans>}
						onSelect={(dataset) =>
							navigate({ to: "/training", search: { newRun: true, dataset } })
						}
					/>
				</TabsContent>
				<TabsContent value="downloaded" className="mt-4">
					<DownloadedModels
						onUseAsBase={(id) => startChat(BASE_MODEL_PROMPT, id)}
					/>
				</TabsContent>
			</Tabs>
		</TrainingWorkspace>
	);
}
