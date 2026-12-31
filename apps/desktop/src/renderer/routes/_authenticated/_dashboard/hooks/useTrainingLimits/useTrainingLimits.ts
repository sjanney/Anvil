import type { TrainingLimits } from "@anvil/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useTrainingCompute } from "../useTrainingCompute";

export function useTrainingLimits() {
	const cache = useQueryClient();
	const { activeHostUrl, requireClient } = useAnvilHost();
	const { data } = useTrainingCompute();
	const save = useMutation({
		mutationFn: async (changes: Partial<TrainingLimits>) => {
			return requireClient().anvilRuns.setLimits.mutate(changes);
		},
		onSuccess: () =>
			cache.invalidateQueries({ queryKey: ["anvil-training", activeHostUrl] }),
	});
	return { limits: data?.limits, save };
}
