import { Trans } from "@lingui/react/macro";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@superset/ui/tabs";
import { createFileRoute } from "@tanstack/react-router";
import { AnvilSectionIntro } from "../../components/AnvilSectionIntro";
import { HubBrowser } from "../components/HubBrowser";
import { TrainingWorkspace } from "../components/TrainingWorkspace";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/models/",
)({
	validateSearch: (search: Record<string, unknown>): { q?: string } =>
		typeof search.q === "string" ? { q: search.q.trim().slice(0, 120) } : {},
	component: TrainingModelsPage,
});

function TrainingModelsPage() {
	const { q } = Route.useSearch();
	return (
		<TrainingWorkspace>
			<AnvilSectionIntro
				title={<Trans>Models</Trans>}
				description={
					<Trans>
						Browse models and datasets on Hugging Face and download them to this
						machine.
					</Trans>
				}
			/>
			<Tabs defaultValue="models">
				<TabsList className="rounded-full">
					<TabsTrigger value="models" className="rounded-full">
						<Trans>Models</Trans>
					</TabsTrigger>
					<TabsTrigger value="datasets" className="rounded-full">
						<Trans>Datasets</Trans>
					</TabsTrigger>
				</TabsList>
				<TabsContent value="models" className="mt-4">
					<HubBrowser key={q ?? ""} kind="models" initialQuery={q} />
				</TabsContent>
				<TabsContent value="datasets" className="mt-4">
					<HubBrowser kind="datasets" />
				</TabsContent>
			</Tabs>
		</TrainingWorkspace>
	);
}
