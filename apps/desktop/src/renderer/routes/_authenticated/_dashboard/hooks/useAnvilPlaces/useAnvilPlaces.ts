import type { ProviderGpu, ProviderId } from "@anvil/core";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { livePoll } from "../../utils/livePoll";
import { useLoadState } from "../useLoadState";
import { placesSupport } from "./utils/placesSupport";

const POLL_MS = 10_000;
const PRICE_AGE_MS = 60_000;

/** The other machines, the providers, their prices and what runs there cost. */
export function useAnvilPlaces({
	enabled = true,
	live = false,
}: {
	enabled?: boolean;
	live?: boolean;
} = {}) {
	const { activeHostUrl, client, isOffline } = useAnvilHost();
	const key = ["anvil-training", activeHostUrl, "places"];
	const poll = live && livePoll(POLL_MS);
	const machines = useQuery({
		queryKey: [...key, "machines"],
		queryFn: () => client?.anvilPlaces.machines.query() ?? Promise.resolve([]),
		enabled: enabled && !!client,
		refetchInterval: poll,
		retry: false,
	});
	const { loadError } = useLoadState(machines, activeHostUrl ?? "", isOffline);
	// A failed refresh keeps the machines on screen.
	const support = placesSupport({
		isSuccess: machines.data !== undefined,
		error: loadError,
	});
	const isReady = support === "ready";
	const providers = useQuery({
		queryKey: [...key, "providers"],
		queryFn: () => client?.anvilPlaces.providers.query() ?? Promise.resolve([]),
		enabled: enabled && isReady,
		refetchInterval: poll,
		retry: false,
	});
	const costs = useQuery({
		queryKey: [...key, "costs"],
		queryFn: () => client?.anvilPlaces.costs.query() ?? Promise.resolve(null),
		enabled: enabled && isReady,
		refetchInterval: poll,
		retry: false,
	});
	const connected = (providers.data ?? []).filter(
		(provider) => provider.supported && provider.connected,
	);
	const prices = useQueries({
		queries: connected.map(({ provider }) => ({
			queryKey: [...key, "gpus", provider],
			queryFn: () =>
				client?.anvilPlaces.providerGpus.query({ provider }) ??
				Promise.resolve([]),
			staleTime: PRICE_AGE_MS,
			retry: false,
		})),
	});
	const gpus: Partial<Record<ProviderId, ProviderGpu[]>> = {};
	const gpuErrors: Partial<Record<ProviderId, unknown>> = {};
	for (const [index, { provider }] of connected.entries()) {
		gpus[provider] = prices[index]?.data;
		gpuErrors[provider] = prices[index]?.error ?? undefined;
	}
	return {
		support,
		machines: machines.data ?? [],
		providers: providers.data ?? [],
		costs: costs.data ?? undefined,
		gpus,
		gpuErrors,
		error: loadError ?? machines.error ?? providers.error ?? costs.error,
		refetch: () => {
			void machines.refetch();
			if (!isReady) return;
			void providers.refetch();
			void costs.refetch();
		},
	};
}

export type AnvilPlaces = ReturnType<typeof useAnvilPlaces>;
