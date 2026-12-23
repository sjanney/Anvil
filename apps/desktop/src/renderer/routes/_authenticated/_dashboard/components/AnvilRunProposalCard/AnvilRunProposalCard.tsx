import {
	isPaidPlace,
	isTinyTextModelSpec,
	type RunSpec,
	runSpecSchema,
} from "@anvil/core";
import { Trans } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Badge } from "@superset/ui/badge";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { AnvilDisclosure } from "renderer/routes/_authenticated/_dashboard/components/AnvilDisclosure";
import { useAnvilPlaces } from "../../hooks/useAnvilPlaces";
import { useGpuLabel } from "../../hooks/useGpuLabel";
import { usePlaceName } from "../../hooks/usePlaceName";
import { useTrainingCompute } from "../../hooks/useTrainingCompute";
import { paidTimeLimit } from "../../utils/paidRun";
import { AnvilRunCard } from "../AnvilRunCard";
import { PaidRunProposal } from "./components/PaidRunProposal";

export function AnvilRunProposalCard({
	proposalId,
	projectName,
	showRun = true,
}: {
	proposalId: string;
	projectName?: string;
	showRun?: boolean;
}) {
	const navigate = useNavigate();
	const gpuLabel = useGpuLabel();
	const { activeHostUrl, client } = useAnvilHost();
	const cache = useQueryClient();
	const editId = useId();
	const [edit, setEdit] = useState<string | null>(null);
	const [invalidSpec, setInvalidSpec] = useState(false);
	const proposalKey = ["anvil-training", activeHostUrl, "proposal", proposalId];
	const proposal = useQuery({
		queryKey: proposalKey,
		queryFn: () =>
			client?.anvilRuns.proposal.query({ id: proposalId }) ??
			Promise.resolve(null),
		enabled: !!client,
		retry: false,
		refetchInterval: (entry) =>
			entry.state.data?.status === "pending" ? 3000 : false,
	});
	const resolve = useMutation({
		mutationFn: async (input: { approve: boolean; spec?: RunSpec }) =>
			client?.anvilRuns.resolveProposal.mutate({ id: proposalId, ...input }),
		onSuccess: async (result) => {
			cache.setQueryData(proposalKey, result ?? null);
			await cache.invalidateQueries({
				queryKey: ["anvil-training", activeHostUrl, "proposals"],
			});
			if (result?.status === "approved" && !showRun) {
				void navigate({
					to: "/training/$runId",
					params: { runId: proposalId },
				});
			}
		},
	});
	const plan = proposal.data;
	const isPaid = isPaidPlace(plan?.place);
	const places = useAnvilPlaces({
		enabled: !!plan?.place && plan.place.kind !== "local",
		live: plan?.status === "pending",
	});
	const compute = useTrainingCompute({ enabled: isPaid });
	const placeName = usePlaceName();
	if (!plan) return null;
	if (plan.status === "approved")
		return showRun ? <AnvilRunCard runId={proposalId} /> : null;
	const name = placeName(plan.place, places);

	if (isPaid && plan.status === "pending") {
		const hostMinutes = compute.data?.limits.maxRunMinutes;
		return (
			<PaidRunProposal
				name={plan.spec.name}
				projectName={projectName}
				placeName={name ?? ""}
				usdPerHour={plan.usdPerHour ?? null}
				maxMinutes={hostMinutes && paidTimeLimit(plan.spec, hostMinutes)}
				command={[plan.spec.command, ...plan.spec.args].join(" ")}
				costs={places.costs}
				isResolving={resolve.isPending}
				error={resolve.error ? errorMessage(resolve.error) : null}
				onApprove={() => resolve.mutate({ approve: true })}
				onDecline={() => resolve.mutate({ approve: false })}
			/>
		);
	}

	function start() {
		if (edit === null) {
			resolve.mutate({ approve: true });
			return;
		}
		try {
			const spec = runSpecSchema.parse(JSON.parse(edit));
			resolve.mutate({ approve: true, spec });
		} catch {
			setInvalidSpec(true);
		}
	}

	return (
		<section className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h3 className="min-w-0 break-words font-medium text-sm">
					{plan.spec.name}
				</h3>
				<Badge variant="outline">
					{plan.status === "pending" ? (
						<Trans>Plan</Trans>
					) : (
						<Trans>Canceled</Trans>
					)}
				</Badge>
			</div>
			<p className="text-muted-foreground text-sm">
				{projectName && <>{projectName} · </>}
				{name ?? gpuLabel(plan)}
			</p>
			{plan.status === "pending" && isTinyTextModelSpec(plan.spec) && (
				<p className="rounded-lg bg-[var(--anvil-air)] px-3 py-2 text-sm">
					<Trans>
						Train from scratch on sample text for 60 steps. Saves validation
						loss and a checkpoint.
					</Trans>
				</p>
			)}
			{plan.status === "pending" && (
				<>
					<AnvilDisclosure
						label={<Trans>Command</Trans>}
						className="text-muted-foreground text-sm"
					>
						<pre className="mt-2 select-text whitespace-pre-wrap break-words font-mono text-xs">
							{[plan.spec.command, ...plan.spec.args].join("\n")}
						</pre>
					</AnvilDisclosure>
					{edit !== null && (
						<label htmlFor={editId} className="block space-y-2 text-sm">
							<Trans>Run spec</Trans>
							<Textarea
								id={editId}
								value={edit}
								onChange={(event) => {
									setEdit(event.target.value);
									setInvalidSpec(false);
								}}
								aria-invalid={invalidSpec}
								rows={5}
								spellCheck={false}
							/>
						</label>
					)}
					{invalidSpec && (
						<p role="alert" className="text-destructive text-sm">
							<Trans>The run spec is not valid JSON.</Trans>
						</p>
					)}
					{resolve.error && (
						<p role="alert" className="text-destructive text-sm">
							{errorMessage(resolve.error)}
						</p>
					)}
					<div className="flex flex-wrap justify-end gap-2">
						{edit === null && (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={resolve.isPending}
								onClick={() => setEdit(JSON.stringify(plan.spec, null, 2))}
							>
								<Trans>Edit</Trans>
							</Button>
						)}
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={resolve.isPending}
							onClick={() => resolve.mutate({ approve: false })}
						>
							<Trans>Decline</Trans>
						</Button>
						<Button
							type="button"
							size="sm"
							disabled={resolve.isPending}
							onClick={start}
						>
							<Trans>Start run</Trans>
						</Button>
					</div>
				</>
			)}
		</section>
	);
}
