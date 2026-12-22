import type { TrainingLimits } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useTrainingCompute } from "../useTrainingCompute";

export function useTrainingLimits() {
	const { t } = useLingui();
	const cache = useQueryClient();
	const { activeHostUrl, client } = useAnvilHost();
	const { data } = useTrainingCompute();
	const save = useMutation({
		mutationFn: async (changes: Partial<TrainingLimits>) => {
			if (!client) throw new Error(t`The host service is not running`);
			return client.anvilRuns.setLimits.mutate(changes);
		},
		onSuccess: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
	});
	return { limits: data?.limits, save };
}
