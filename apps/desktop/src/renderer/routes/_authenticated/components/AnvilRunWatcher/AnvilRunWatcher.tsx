import type { RunStatus } from "@anvil/core";
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/use-format";
import { toast } from "@superset/ui/sonner";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useDocumentVisible } from "renderer/hooks/useDocumentVisible";
import { useAnvilHost } from "renderer/lib/anvil-demo/useAnvilHost";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { RUNS_PAGE } from "renderer/routes/_authenticated/_dashboard/training/hooks/useTrainingRuns";
import {
	headlineMetric,
	metricLabel,
} from "renderer/routes/_authenticated/_dashboard/training/utils/runMetrics";
import { NOTIFICATION_EVENTS } from "shared/constants";
import { recentRuns } from "./utils/recentRuns";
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
	const isVisible = useDocumentVisible();
	const polling = {
		retry: false,
		refetchInterval: (query: { state: { status: string } }) =>
			query.state.status === "error" ? RETRY_MS : POLL_MS,
		refetchIntervalInBackground: true,
	};
	const seen = useRef<{
		host: string | null;
		since: number;
		statuses: ReadonlyMap<string, RunStatus>;
	} | null>(null);
	const all = useQuery({
		...polling,
		queryKey: ["anvil-training", activeHostUrl, "list"],
		queryFn: () =>
			client?.anvilRuns.list.query({ limit: RUNS_PAGE, withPinned: true }) ??
			Promise.resolve([]),
		enabled: !!client && isVisible,
	});
	// Nobody sees the list of a hidden window, so it needs only the runs that can end.
	const recent = useQuery({
		...polling,
		queryKey: ["anvil-training", activeHostUrl, "watch"],
		queryFn: () =>
			client
				? recentRuns(
						(limit) => client.anvilRuns.list.query({ limit }),
						seen.current?.host === activeHostUrl
							? seen.current.statuses
							: new Map(),
						RUNS_PAGE,
					)
				: Promise.resolve([]),
		enabled: !!client && !isVisible,
	});
	const isAll = all.dataUpdatedAt >= recent.dataUpdatedAt;
	const runs = isAll ? all.data : recent.data;

	electronTrpc.notifications.subscribe.useSubscription(undefined, {
		onData: (event) => {
			if (
				event.type === NOTIFICATION_EVENTS.OPEN_ROUTE &&
				event.data?.path.startsWith("/training")
			)
				void navigate({ href: event.data.path });
		},
	});

	const describe = (ended: WatchedRun[]) => {
		const [run] = ended;
		if (!run) return null;
		if (ended.length > 1) {
			const failed = ended.filter(({ status }) => status !== "succeeded");
			return {
				id: `anvil-runs:${run.id}`,
				path: "/training",
				failed: failed.length > 0,
				title: t({
					message: plural(ended.length, {
						one: "# run ended",
						other: "# runs ended",
					}),
				}),
				lines: [
					failed.length > 0
						? t({
								message: plural(failed.length, {
									one: "# did not finish",
									other: "# did not finish",
								}),
							})
						: ended.map(({ spec }) => spec.name).join(", "),
				],
				action: t`Open runs`,
			};
		}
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
		return {
			id: `anvil-run:${run.id}`,
			path: runPath(run.id),
			failed,
			title,
			lines: result ? [run.spec.name, result] : [run.spec.name],
			action: t`Open run`,
		};
	};

	const announce = (ended: WatchedRun[]) => {
		const news = describe(ended);
		if (!news) return;
		if (document.hasFocus()) {
			if (pathname.replace(/\/$/, "") === news.path) return;
			const show = news.failed ? toast.error : toast.success;
			show(news.title, {
				description: news.lines.join(" · "),
				action: {
					label: news.action,
					onClick: () => void navigate({ href: news.path }),
				},
			});
			return;
		}
		void electronTrpcClient.notifications.showNative
			.mutate({
				id: news.id,
				title: news.title,
				body: news.lines.join("\n"),
				clickPath: news.path,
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
			announceRef.current(runEvents(last.statuses, runs, last.since));
		const statuses = new Map(runs.map(({ id, status }) => [id, status]));
		if (!isAll && last?.host === activeHostUrl)
			for (const [id, status] of last.statuses)
				if (!statuses.has(id)) statuses.set(id, status);
		seen.current = {
			host: activeHostUrl,
			since: last?.host === activeHostUrl ? last.since : Date.now(),
			statuses,
		};
	}, [runs, isAll, activeHostUrl]);

	return null;
}
