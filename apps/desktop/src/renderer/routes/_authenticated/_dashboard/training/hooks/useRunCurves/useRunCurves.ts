import { useQueries } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { RUN_COLORS } from "../../constants";

const MAX_CURVES = RUN_COLORS.length;

/** The training metrics of a few runs, by run id. More curves than colors would not be readable. */
export function useRunCurves(runIds: readonly string[]) {
	const { activeHostUrl, client } = useAnvilHost();
	const ids = runIds.slice(0, MAX_CURVES);
	const runs = useQueries({
		queries: ids.map((id) => ({
			queryKey: ["anvil-training", activeHostUrl, "run", id],
			queryFn: () => (client ? client.anvilRuns.get.query({ id }) : null),
			enabled: !!client,
			retry: false,
		})),
	});
	return new Map(
		runs.map(({ data }, index) => [
			ids[index] ?? "",
			data?.progress?.samples ?? [],
		]),
	);
}
