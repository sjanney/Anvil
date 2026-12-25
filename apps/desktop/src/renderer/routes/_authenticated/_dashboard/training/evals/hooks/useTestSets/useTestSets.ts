import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import type { HostServiceClient } from "renderer/lib/host-service-client";

type Procedures = HostServiceClient["anvilRuns"]["testSets"];
export type TestSetSummary = Awaited<
	ReturnType<Procedures["list"]["query"]>
>[number];
export type TestSet = Awaited<ReturnType<Procedures["get"]["query"]>>;

/** The saved test sets of this machine. */
export function useTestSets() {
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const queryKey = ["anvil-test-sets", activeHostUrl];
	const refresh = () => cache.invalidateQueries({ queryKey });
	const onError = (error: unknown) => toast.error(errorMessage(error));
	const sets = useQuery({
		queryKey,
		queryFn: () => client?.anvilRuns.testSets.list.query() ?? [],
		enabled: !!client,
		retry: false,
	});
	const open = useMutation({
		mutationFn: async (ref: string) =>
			await client?.anvilRuns.testSets.get.query({ ref }),
		onError,
	});
	const save = useMutation({
		mutationFn: async (input: Parameters<Procedures["save"]["mutate"]>[0]) =>
			await client?.anvilRuns.testSets.save.mutate(input),
		onSuccess: refresh,
		onError,
	});
	const remove = useMutation({
		mutationFn: async (name: string) =>
			await client?.anvilRuns.testSets.remove.mutate({ name }),
		onSuccess: refresh,
		onError,
	});
	return { sets: sets.data ?? [], open, save, remove };
}
