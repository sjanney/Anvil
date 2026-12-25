import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useCheckpoints } from "../useCheckpoints";

/** A model on this machine that the playground and evals can open. */
export interface TestModel {
	key: string;
	name: string;
	kind: "checkpoint" | "model";
	/** The checkpoint within its run. */
	checkpoint: string | null;
	updatedAt: number | null;
	/** Absent from a host older than these marks. */
	best?: boolean;
	kept?: boolean;
	/** The model that this checkpoint was trained from. */
	baseModel: string | null;
	input: { model: string } | { checkpointRunId: string; checkpoint: string };
}

const checkpointKey = (runId: string, name: string) => `${runId}/${name}`;

export function useTestModels(
	search: { model?: string; run?: string; checkpoint?: string } = {},
) {
	const { activeHostUrl, client } = useAnvilHost();
	const checkpoints = useCheckpoints();
	const downloads = useQuery({
		queryKey: ["anvil-model-downloads", activeHostUrl],
		queryFn: () => client?.anvilRuns.modelDownloads.query() ?? [],
		enabled: !!client,
		retry: false,
	});
	const models = useMemo<TestModel[]>(
		() => [
			...(checkpoints.data ?? []).map((saved) => ({
				key: checkpointKey(saved.runId, saved.name),
				name: saved.runName,
				kind: "checkpoint" as const,
				checkpoint: saved.name,
				updatedAt: saved.updatedAt,
				best: saved.best,
				kept: saved.kept,
				baseModel: saved.baseModel,
				input: { checkpointRunId: saved.runId, checkpoint: saved.name },
			})),
			...(downloads.data ?? [])
				.filter(
					({ status, textGeneration }) =>
						status === "downloaded" && textGeneration !== false,
				)
				.map(({ id }) => ({
					key: id,
					name: id,
					kind: "model" as const,
					checkpoint: null,
					updatedAt: null,
					baseModel: null,
					input: { model: id },
				})),
		],
		[checkpoints.data, downloads.data],
	);
	const asked = search.run
		? models.find(({ key }) =>
				search.checkpoint
					? key === checkpointKey(search.run ?? "", search.checkpoint)
					: key.startsWith(`${search.run}/`),
			)
		: models.find(({ key }) => key === search.model);
	return {
		models,
		// Another model in its place would get a score that belongs to this one.
		initial: search.run || search.model ? asked : models[0],
		isLoading: !client || checkpoints.isPending || downloads.isPending,
		baseOf: (model: TestModel | undefined) =>
			model?.baseModel
				? models.find(({ key }) => key === model.baseModel)
				: undefined,
	};
}
