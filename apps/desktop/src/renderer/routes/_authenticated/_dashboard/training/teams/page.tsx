import { createFileRoute } from "@tanstack/react-router";
import { TeamsWorkbench } from "./components/TeamsWorkbench";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/teams/",
)({
	validateSearch: (
		search: Record<string, unknown>,
	): { id?: string; task?: string } => ({
		id: typeof search.id === "string" ? search.id : undefined,
		task: typeof search.task === "string" ? search.task : undefined,
	}),
	component: TeamsPage,
});

function TeamsPage() {
	const { id, task } = Route.useSearch();
	return <TeamsWorkbench id={id} taskId={task} />;
}
