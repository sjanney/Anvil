import type { PlanCard as PlanCardData } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { useAnvilRun } from "../../../../hooks/useAnvilRun";
import { useAnvilRuns } from "../../../../hooks/useAnvilRuns";
import { useRunHistory } from "../../../../training/hooks/useRunHistory";
import { isActiveRun } from "../../../../training/utils/isActiveRun";
import type { ChatCardChrome } from "../../types";
import { cardRunId } from "../../utils/cardRunId";
import { MAX_PLAN_SLOTS, type PlannedRun } from "../../utils/planRuns";
import { ChatCardFrame } from "../ChatCardFrame";
import { ChatCardNotice } from "../ChatCardNotice";
import { PlanCardView } from "./components/PlanCardView";
import { StartedRunsView } from "./components/StartedRunsView";

const NO_RUNS: string[] = [];

export function PlanCard({
	card,
	chrome,
	scope,
	chatSessionId,
}: {
	card: PlanCardData;
	chrome: ChatCardChrome;
	scope: string;
	chatSessionId?: string | undefined;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const runsKey = ["anvil-training", activeHostUrl];
	const slots = useMemo(
		() =>
			Array.from({ length: MAX_PLAN_SLOTS }, (_, slot) =>
				cardRunId(scope, chrome.source, slot),
			),
		[scope, chrome.source],
	);
	const bases = useAnvilRuns(card.runs);
	const first = useAnvilRun(slots[0] ?? null);
	const started = useAnvilRuns(first.run ? slots : NO_RUNS);
	const history = useRunHistory();
	const compute = useQuery({
		queryKey: [...runsKey, "compute"],
		queryFn: () => client?.anvilRuns.compute.query() ?? null,
		enabled: !!client,
		retry: false,
	});
	const refresh = () => cache.invalidateQueries({ queryKey: runsKey });
	const start = useMutation({
		mutationFn: async (planned: readonly PlannedRun[]) => {
			for (const [slot, { baseId, seed, name, args }] of planned.entries())
				await client?.anvilRuns.rerun.mutate({
					id: baseId,
					newId: slots[slot],
					seed,
					name,
					args,
					chatSessionId,
				});
		},
		onError: (error) => toast.error(errorMessage(error)),
		onSettled: refresh,
	});
	const cancel = useMutation({
		mutationFn: async () => {
			for (const run of started.runs.toReversed())
				if (isActiveRun(run))
					await client?.anvilRuns.cancel.mutate({ id: run.id });
		},
		onError: (error) => toast.error(errorMessage(error)),
		onSettled: refresh,
	});
	const title = card.title ?? t({ message: "Next runs" });

	if (first.run && !start.isPending)
		return (
			<StartedRunsView
				title={title}
				chrome={chrome}
				runs={started.runs.length ? started.runs : [first.run]}
				hasNewCode={started.runs.some(({ parentRunId, provenance }) => {
					const base = bases.runs.find(({ id }) => id === parentRunId);
					return (
						!!provenance?.code &&
						!!base?.provenance?.code &&
						provenance.code !== base.provenance.code
					);
				})}
				isCanceling={cancel.isPending}
				onCancel={() => cancel.mutate()}
				onOpenRun={(runId) =>
					navigate({ to: "/training/$runId", params: { runId } })
				}
				onCompare={(runIds) =>
					navigate({
						to: "/training/compare",
						search: { runs: [...card.runs, ...runIds].join(",") },
					})
				}
			/>
		);
	if (bases.isLoading || first.isLoading || !bases.runs.length)
		return (
			<ChatCardFrame title={title} chrome={chrome}>
				<ChatCardNotice>
					{!bases.isLoading && !first.isLoading && (
						<Trans>These runs are not on this machine.</Trans>
					)}
				</ChatCardNotice>
			</ChatCardFrame>
		);
	return (
		<PlanCardView
			card={card}
			title={title}
			chrome={chrome}
			bases={bases.runs}
			history={history}
			gpuCount={compute.data?.gpus.length ?? 1}
			isStarting={start.isPending}
			onStart={(planned) => start.mutate(planned)}
		/>
	);
}
