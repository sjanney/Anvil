import type { MachineInput } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";

export function useMachineActions() {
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
	const refresh = useMutation({
		mutationFn: (id: string) => host().refreshMachine.mutate({ id }),
		onSettled: reload,
	});
	const remove = useMutation({
		mutationFn: (id: string) => host().removeMachine.mutate({ id }),
		onSettled: reload,
	});
	return {
		check: (input: Omit<MachineInput, "name">) =>
			host().checkMachine.mutate(input),
		add: async (input: MachineInput) => {
			await host().addMachine.mutate(input);
			await reload();
		},
		refresh,
		remove,
	};
}
