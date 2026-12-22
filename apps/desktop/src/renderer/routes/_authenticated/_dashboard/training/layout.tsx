import { createFileRoute, Outlet } from "@tanstack/react-router";
import { RunsWorkbench } from "./components/RunsWorkbench";
import { useWorkbenchLocation } from "./hooks/useWorkbenchLocation";

export const Route = createFileRoute("/_authenticated/_dashboard/training")({
	component: TrainingLayout,
});

function TrainingLayout() {
	const { isWorkbench } = useWorkbenchLocation();
	return isWorkbench ? (
		<RunsWorkbench>
			<Outlet />
		</RunsWorkbench>
	) : (
		<Outlet />
	);
}
