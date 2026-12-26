import { useQuery } from "@tanstack/react-query";
import { useNow } from "renderer/hooks/useNow";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useDismissedStore } from "../../stores/dismissedStore";
import { RUNS_PAGE } from "../../training/hooks/useTrainingRuns";
import { needsYouItems } from "../../utils/needsYouItems";
import { runsThatNeedYou } from "../../utils/runsThatNeedYou";

const POLL_MS = 10_000;
const CLOCK_TICK_MS = 60_000;

/** Everything in Anvil that waits for a person. Shares its data with the pages. */
export function useNeedsYou() {
	const { activeHostUrl, client } = useAnvilHost();
	const dismissed = useDismissedStore((state) => state.keys);
	const now = useNow(CLOCK_TICK_MS).getTime();
	const polled = {
		enabled: !!client,
		refetchInterval: POLL_MS,
		retry: false,
	};
	const training = ["anvil-training", activeHostUrl];
	const runs = useQuery({
		...polled,
		queryKey: [...training, "list"],
		queryFn: () =>
			client?.anvilRuns.list.query({ limit: RUNS_PAGE, withPinned: true }) ??
			Promise.resolve([]),
	});
	const proposals = useQuery({
		...polled,
		queryKey: [...training, "proposals"],
		queryFn: () => client?.anvilRuns.proposals.query() ?? Promise.resolve([]),
	});
	const experiments = useQuery({
		...polled,
		queryKey: [...training, "experiments"],
		queryFn: () =>
			client?.anvilRuns.experiments.list.query({}) ?? Promise.resolve([]),
	});
	const teams = useQuery({
		...polled,
		queryKey: ["anvil-teams", activeHostUrl, "list"],
		queryFn: () => client?.anvilTeams.list.query() ?? Promise.resolve([]),
	});
	const items = needsYouItems({
		proposals: proposals.data ?? [],
		experiments: experiments.data ?? [],
		teams: teams.data ?? [],
		dismissed,
	});
	return {
		items,
		count:
			items.length + runsThatNeedYou(runs.data ?? [], now, dismissed).length,
	};
}
