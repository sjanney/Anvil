import { runSpecSchema } from "@anvil/core";
import { Trans, useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { Button } from "@superset/ui/button";
import { Textarea } from "@superset/ui/textarea";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { RunDetails } from "./components/RunDetails";

export const Route = createFileRoute("/_authenticated/_dashboard/training/")({
	component: TrainingPage,
	validateSearch: (search: Record<string, unknown>): { run?: string } =>
		typeof search.run === "string" ? { run: search.run } : {},
});

const exampleSpec = JSON.stringify(
	{
		version: 1,
		name: "Linear regression",
		command: "python3",
		args: ["-u", "train.py"],
	},
	null,
	2,
);

function TrainingPage() {
	const { t } = useLingui();
	const { activeHostUrl } = useLocalHostService();
	const client = activeHostUrl
		? getHostServiceClientByUrl(activeHostUrl)
		: null;
	const cache = useQueryClient();
	const key = ["anvil-training", activeHostUrl];
	const [projectId, setProjectId] = useState("");
	const [spec, setSpec] = useState("");
	const { run: linkedRun } = Route.useSearch();
	const [selected, setSelected] = useState<string | undefined>(linkedRun);
	const [invalid, setInvalid] = useState(false);
	const projects = useQuery({
		queryKey: [...key, "projects"],
		queryFn: () => client?.project.list.query() ?? Promise.resolve([]),
		enabled: !!client,
	});
	const runs = useQuery({
		queryKey: [...key, "list"],
		queryFn: () => client?.anvilRuns.list.query() ?? Promise.resolve([]),
		enabled: !!client,
		refetchInterval: (query) => (query.state.status === "error" ? false : 3000),
		retry: false,
	});
	const activeProject =
		projectId ||
		(projects.data?.length === 1 ? projects.data[0]?.id : undefined);
	const runId = selected ?? runs.data?.[0]?.id;
	const details = useQuery({
		queryKey: [...key, "run", runId],
		queryFn: async () =>
			client && runId ? client.anvilRuns.get.query({ id: runId }) : null,
		enabled: !!client && !!runId,
		retry: false,
		refetchInterval: (query) => {
			const status = query.state.data?.status;
			return status === "queued" ||
				status === "running" ||
				status === "canceling"
				? 1000
				: false;
		},
	});
	const launch = useMutation({
		mutationFn: (
			input: Parameters<
				NonNullable<typeof client>["anvilRuns"]["launch"]["mutate"]
			>[0],
		) => {
			if (!client) throw new Error(t`Unavailable`);
			return client.anvilRuns.launch.mutate(input);
		},
		onSuccess: (run) => {
			if (run) setSelected(run.id);
			void cache.invalidateQueries({ queryKey: key });
		},
	});
	const cancel = useMutation({
		mutationFn: (id: string) =>
			client?.anvilRuns.cancel.mutate({ id }) ?? Promise.resolve(null),
		onSuccess: () => cache.invalidateQueries({ queryKey: key }),
	});
	function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		try {
			const parsed = runSpecSchema.parse(JSON.parse(spec));
			setInvalid(false);
			launch.mutate({
				id: crypto.randomUUID(),
				projectId: activeProject ?? "",
				spec: parsed,
			});
		} catch {
			setInvalid(true);
		}
	}

	const error =
		runs.error ??
		projects.error ??
		details.error ??
		launch.error ??
		cancel.error;
	return (
		<main className="h-full overflow-auto bg-background p-6">
			<div className="mx-auto max-w-5xl space-y-5">
				<h1 className="text-xl font-semibold">
					<Trans>Training runs</Trans>
				</h1>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{errorMessage(error)}
					</p>
				)}
				<div className="grid gap-5 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
					<div className="space-y-4">
						<form onSubmit={submit} className="space-y-3 rounded-lg border p-4">
							<label className="block space-y-1 text-sm">
								<span>
									<Trans>Project</Trans>
								</span>
								<select
									className="block w-full rounded border bg-background px-2 py-1.5"
									value={activeProject ?? ""}
									onChange={(event) => setProjectId(event.target.value)}
								>
									<option value="">
										<Trans>Select a project</Trans>
									</option>
									{projects.data?.map((project) => (
										<option key={project.id} value={project.id}>
											{project.name}
										</option>
									))}
								</select>
							</label>
							<label
								htmlFor="anvil-run-spec"
								className="block space-y-1 text-sm"
							>
								<span>
									<Trans>Run spec</Trans>
								</span>
								<Textarea
									id="anvil-run-spec"
									className="min-h-40 font-mono text-xs"
									aria-invalid={invalid}
									value={spec}
									placeholder={exampleSpec}
									onChange={(event) => {
										setSpec(event.target.value);
										setInvalid(false);
									}}
								/>
							</label>
							{invalid && (
								<p role="alert" className="text-sm text-destructive">
									<Trans>Invalid run spec</Trans>
								</p>
							)}
							<Button
								type="submit"
								disabled={
									!client ||
									runs.isError ||
									!activeProject ||
									!spec ||
									launch.isPending
								}
							>
								<Trans>Run</Trans>
							</Button>
						</form>
						{runs.data?.length === 0 && (
							<p className="text-sm text-muted-foreground">
								<Trans>No runs yet</Trans>
							</p>
						)}
						<ul className="space-y-1">
							{runs.data?.map((run) => (
								<li key={run.id}>
									<Button
										className="w-full justify-start"
										variant={run.id === runId ? "secondary" : "ghost"}
										onClick={() => setSelected(run.id)}
									>
										<span className="truncate">{run.spec.name}</span>
									</Button>
								</li>
							))}
						</ul>
					</div>
					{details.data && (
						<RunDetails
							name={details.data.spec.name}
							status={details.data.status}
							logTail={details.data.logTail}
							logTruncated={details.data.logTruncated}
							artifacts={details.data.artifacts}
							onCancel={() => {
								if (runId && !cancel.isPending) cancel.mutate(runId);
							}}
						/>
					)}
				</div>
			</div>
		</main>
	);
}
