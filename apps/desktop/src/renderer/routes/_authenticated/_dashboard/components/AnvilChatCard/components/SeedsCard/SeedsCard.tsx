import {
	experimentResults,
	type SeedsCard as SeedsCardData,
} from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useAnvilRuns } from "../../../../hooks/useAnvilRuns";
import { metricDirection } from "../../../../training/utils/bestRunByMetric";
import { headlineMetric } from "../../../../training/utils/runMetrics";
import type { ChatCardChrome } from "../../types";
import { type SeedGroup, seedGroups } from "../../utils/seedGroups";
import { ChatCardFrame } from "../ChatCardFrame";
import { ChatCardNotice } from "../ChatCardNotice";
import { SeedsCardView } from "./components/SeedsCardView";

const POLL_MS = 5000;
const NO_RUNS: string[] = [];

interface SeedResults {
	metric: string;
	direction: "min" | "max";
	groups: SeedGroup[];
}

function useSeedResults(card: SeedsCardData): {
	results: SeedResults | null;
	isLoading: boolean;
} {
	const { activeHostUrl, client } = useAnvilHost();
	const { experiment: id } = card;
	const experiment = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "experiment", id],
		queryFn: () =>
			client && id ? client.anvilRuns.experiments.get.query({ id }) : null,
		enabled: !!client && !!id,
		retry: false,
		refetchInterval: (query) =>
			query.state.data?.status === "active" ? POLL_MS : false,
	});
	const listed = useAnvilRuns(card.runs ?? NO_RUNS);
	if (id) {
		const { data } = experiment;
		return {
			isLoading: experiment.isPending,
			results: data
				? {
						metric: data.metric,
						direction: data.direction,
						groups: seedGroups(data.results, data.runs),
					}
				: null,
		};
	}
	const metric =
		card.metric ??
		listed.runs
			.map(({ artifacts }) => headlineMetric(artifacts.metrics)?.key)
			.find((key) => key !== undefined);
	const known = metric && metricDirection(metric);
	if (!metric || !known) return { isLoading: listed.isLoading, results: null };
	const direction = known === "lower" ? "min" : "max";
	return {
		isLoading: listed.isLoading,
		results: {
			metric,
			direction,
			groups: seedGroups(
				experimentResults(
					listed.runs.map(({ id, spec, status, artifacts, provenance }) => ({
						id,
						spec,
						status,
						metrics: artifacts.metrics,
						code: provenance?.code ?? provenance?.tree ?? null,
						data: provenance?.data ?? null,
					})),
					{ metric, direction, target: null },
				),
				listed.runs.map(({ id, spec, artifacts }) => ({
					id,
					name: spec.name,
					seed: spec.seed ?? null,
					value: artifacts.metrics?.[metric] ?? null,
				})),
			),
		},
	};
}

export function SeedsCard({
	card,
	chrome,
}: {
	card: SeedsCardData;
	chrome: ChatCardChrome;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { results, isLoading } = useSeedResults(card);
	if (isLoading || !results?.groups.length)
		return (
			<ChatCardFrame
				title={card.title ?? t({ message: "Results by seed" })}
				chrome={chrome}
			>
				<ChatCardNotice>
					{!isLoading && (
						<Trans>No finished run has a result to compare yet.</Trans>
					)}
				</ChatCardNotice>
			</ChatCardFrame>
		);
	return (
		<SeedsCardView
			{...results}
			title={card.title}
			chrome={chrome}
			onOpenRun={(runId) =>
				navigate({ to: "/training/$runId", params: { runId } })
			}
		/>
	);
}
