import { errorMessage } from "@superset/i18n/errors";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { TrainingSetupNotice } from "../TrainingSetupNotice";

const POLL_MS = 2000;

/** Offers to install the training packages. Shows nothing for an older host. */
export function TrainingSetup({ showsReady }: { showsReady?: boolean }) {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const status = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "setup"],
		queryFn: () =>
			client?.anvilRuns.trainingSetup.query() ?? Promise.resolve(null),
		enabled: !!client,
		refetchInterval: ({ state }) =>
			state.data?.state === "running" ? POLL_MS : false,
		retry: false,
	});
	const refresh = () =>
		cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] });
	const start = useMutation({
		mutationFn: async () => client?.anvilRuns.startTrainingSetup.mutate(),
		onSettled: refresh,
	});
	const cancel = useMutation({
		mutationFn: async () => client?.anvilRuns.cancelTrainingSetup.mutate(),
		onSettled: refresh,
	});

	const state = status.data?.state;
	const lastState = useRef(state);
	useEffect(() => {
		// The other parts of the page show the Python that Anvil now uses.
		if (lastState.current === "running" && state === "done")
			void cache.invalidateQueries({
				queryKey: ["anvil-training", activeHostUrl, "compute"],
			});
		lastState.current = state;
	}, [state, activeHostUrl, cache]);

	if (!status.data) return null;
	const error = start.error ?? cancel.error;
	return (
		<TrainingSetupNotice
			status={status.data}
			showsReady={showsReady}
			isBusy={start.isPending || cancel.isPending}
			error={error ? errorMessage(error) : null}
			onStart={() => start.mutate()}
			onCancel={() => cancel.mutate()}
		/>
	);
}
