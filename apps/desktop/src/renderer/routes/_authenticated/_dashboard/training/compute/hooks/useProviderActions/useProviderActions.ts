import type { ProviderId, SpendingLimits } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export function useProviderActions() {
	const { t } = useLingui();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const host = () => {
		if (!client) throw new Error(t`The host service is not running`);
		return client.anvilPlaces;
	};
	const reload = () =>
		cache.invalidateQueries({
			queryKey: ["anvil-training", activeHostUrl, "places"],
		});
	const disconnect = useMutation({
		mutationFn: (provider: ProviderId) =>
			host().disconnectProvider.mutate({ provider }),
		onSettled: reload,
	});
	return {
		// Not a mutation: the cache of mutations would keep the key.
		connect: async (provider: ProviderId, apiKey: string) => {
			try {
				await host().connectProvider.mutate({ provider, apiKey });
			} finally {
				void reload();
			}
		},
		disconnect,
		setSpendingLimits: async (limits: SpendingLimits) => {
			await host().setSpendingLimits.mutate(limits);
			await reload();
		},
	};
}
