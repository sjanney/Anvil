import { createFileRoute } from "@tanstack/react-router";
import { TeamsWorkbench } from "./components/TeamsWorkbench";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/teams/",
)({
	validateSearch: (search: Record<string, unknown>): { id?: string } => ({
		id: typeof search.id === "string" ? search.id : undefined,
	}),
	component: TeamsPage,
});

function TeamsPage() {
	return <TeamsWorkbench id={Route.useSearch().id} />;
}
