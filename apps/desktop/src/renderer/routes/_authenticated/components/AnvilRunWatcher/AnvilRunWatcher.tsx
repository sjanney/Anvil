import type { RunStatus } from "@anvil/core";
import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { toast } from "@superset/ui/sonner";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import {
	headlineMetric,
	metricLabel,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";
import { NOTIFICATION_EVENTS } from "shared/constants";
import { runEvents, type WatchedRun } from "./utils/runEvents";

const POLL_MS = 5000;
const RETRY_MS = 30_000;
const runPath = (id: string) => `/training/${id}`;

/** Keeps the run list current and tells the person when a run ends. */
export function AnvilRunWatcher() {
	const { t } = useLingui();
	const { formatNumber } = useFormat();
	const navigate = useNavigate();
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});
	const { activeHostUrl, client } = useAnvilHost();
	const { data: runs } = useQuery({
		queryKey: ["anvil-training", activeHostUrl, "list"],
		queryFn: () => client?.anvilRuns.list.query() ?? Promise.resolve([]),
		enabled: !!client,
		retry: false,
		refetchInterval: (query) =>
			query.state.status === "error" ? RETRY_MS : POLL_MS,
		refetchIntervalInBackground: true,
	});
	const seen = useRef<{
		host: string | null;
		since: number;
		statuses: ReadonlyMap<string, RunStatus>;
	} | null>(null);

	electronTrpc.notifications.subscribe.useSubscription(undefined, {
		onData: (event) => {
			if (
				event.type === NOTIFICATION_EVENTS.OPEN_ROUTE &&
				event.data?.path.startsWith("/training/")
			)
				void navigate({ href: event.data.path });
		},
	});

	const announce = (run: WatchedRun) => {
		const path = runPath(run.id);
		const metric = headlineMetric(run.metrics);
		const failed = run.status !== "succeeded";
		const title =
			run.status === "succeeded"
				? t`Run finished`
				: run.status === "failed"
					? t`Run failed`
					: t`Run stopped`;
		const result =
			!failed && metric
				? `${metricLabel(metric.key)} ${formatNumber(metric.value, { maximumSignificantDigits: 4 })}`
				: null;
		if (document.hasFocus()) {
			if (pathname.startsWith(path)) return;
			const show = failed ? toast.error : toast.success;
			show(title, {
				description: result ? `${run.spec.name} · ${result}` : run.spec.name,
				action: {
					label: t`Open run`,
					onClick: () => void navigate({ href: path }),
				},
			});
			return;
		}
		void electronTrpcClient.notifications.showNative
			.mutate({
				id: `anvil-run:${run.id}`,
				title,
				body: result ? `${run.spec.name}\n${result}` : run.spec.name,
				clickPath: path,
			})
			.catch((error: unknown) =>
				console.warn("[AnvilRunWatcher] notification failed:", error),
			);
	};
	const announceRef = useRef(announce);
	announceRef.current = announce;

	useEffect(() => {
		if (!runs) return;
		const last = seen.current;
		if (last?.host === activeHostUrl)
			for (const run of runEvents(last.statuses, runs, last.since))
				announceRef.current(run);
		seen.current = {
			host: activeHostUrl,
			since: last?.host === activeHostUrl ? last.since : Date.now(),
			statuses: new Map(runs.map(({ id, status }) => [id, status])),
		};
	}, [runs, activeHostUrl]);

	return null;
}
