import { useQueries } from "@tanstack/react-query";
import { useDocumentVisible } from "renderer/hooks/useDocumentVisible";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { activeRunPoll } from "../../../utils/activeRunPoll";
import { RUN_COLORS } from "../../constants";

const POLL_MS = 5000;
const MAX_CURVES = RUN_COLORS.length;

/** The training metrics of a few runs, by run id. More curves than colors would not be readable. */
export function useRunCurves(runIds: readonly string[]) {
	const { activeHostUrl, client } = useAnvilHost();
	const isVisible = useDocumentVisible();
	const ids = runIds.slice(0, MAX_CURVES);
	const runs = useQueries({
		queries: ids.map((id) => ({
			queryKey: ["anvil-training", activeHostUrl, "run", id],
			queryFn: () => (client ? client.anvilRuns.get.query({ id }) : null),
			enabled: !!client,
			retry: false,
			refetchInterval: activeRunPoll(POLL_MS),
			refetchIntervalInBackground: isVisible,
		})),
	});
	return new Map(
		runs.map(({ data }, index) => [
			ids[index] ?? "",
			data?.progress?.samples ?? [],
		]),
	);
}
