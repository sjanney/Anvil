import { createFileRoute } from "@tanstack/react-router";
import { ComputeWorkbench } from "./components/ComputeWorkbench";

export const Route = createFileRoute(
	"/_authenticated/_dashboard/training/compute/",
)({
	validateSearch: (search: Record<string, unknown>): { view?: string } => ({
		view: typeof search.view === "string" ? search.view : undefined,
	}),
	component: TrainingComputePage,
});

function TrainingComputePage() {
	const { view } = Route.useSearch();
	return <ComputeWorkbench view={view} />;
}
