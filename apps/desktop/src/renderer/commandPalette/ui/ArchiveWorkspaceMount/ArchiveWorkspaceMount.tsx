import { useLingui } from "@lingui/react/macro";
import { errorMessage } from "@superset/i18n/errors";
import { toast } from "@superset/ui/sonner";
import { useEffect, useRef, useState } from "react";
import { useCloudWorkspaces } from "renderer/hooks/useCloudWorkspaces";
import { useArchiveWorkspaceFlow } from "renderer/lib/workspaces/useArchiveWorkspaceFlow";
import { useArchiveCloudWorkspace } from "renderer/routes/_authenticated/_dashboard/hooks/useArchiveCloudWorkspace";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useArchiveWorkspaceIntent } from "renderer/stores/archive-workspace-intent";
import { ArchiveActiveRunsDialog } from "./components/ArchiveActiveRunsDialog";
import {
	type ActiveRun,
	cancelActiveRuns,
	findActiveRuns,
} from "./utils/activeRuns";

interface RunsQuestion {
	runs: ActiveRun[];
	names: string[];
	archive: () => void;
}

/**
 * Headless consumer of archive requests (see archive-workspace-intent): the
 * one place the archive flows are instantiated. A cloud workspace goes to the
 * cloud archive, every other one to the host archive. Both are reversible and
 * instant, so there is no dialog, except (ANVIL) when training runs still use
 * the workspace. Lives next to DeleteWorkspaceMount at the
 * dashboard level so it outlives every row and menu that can request it.
 */
export function ArchiveWorkspaceMount() {
	const head = useArchiveWorkspaceIntent((s) => s.queue[0] ?? null);
	const shift = useArchiveWorkspaceIntent((s) => s.shift);
	const { archiveWorkspaces } = useArchiveWorkspaceFlow();
	const archiveCloudWorkspace = useArchiveCloudWorkspace();
	const { workspaces: cloudWorkspaces = [] } = useCloudWorkspaces();
	const { t } = useLingui();
	const { findWorkspace, cache } = useHostWorkspaces();
	const [questions, setQuestions] = useState<RunsQuestion[]>([]);
	const question = questions[0] ?? null;
	// The dialog can report one answer twice, so close only the question it showed.
	const closeQuestion = () =>
		setQuestions((current) => current.filter((item) => item !== question));
	// The callbacks' identities follow the workspace lists; a list update
	// mid-flight must not re-run a request the effect already started.
	const startedRef = useRef<number | null>(null);

	useEffect(() => {
		if (!head || startedRef.current === head.requestId) return;
		startedRef.current = head.requestId;
		shift(head.requestId);
		const batchIds = new Set(head.workspaceIds);
		const cloudIds = new Set(
			cloudWorkspaces
				.filter((row) => batchIds.has(row.id))
				.map((row) => row.id),
		);
		for (const id of cloudIds) archiveCloudWorkspace(id, batchIds);
		const workspaceIds = head.workspaceIds.filter((id) => !cloudIds.has(id));
		const archive = () =>
			void archiveWorkspaces({
				workspaceIds,
				batchWorkspaceIds: batchIds,
				source: head.source,
			});
		void findActiveRuns(workspaceIds, (id) => {
			const row = findWorkspace(id);
			return row ? cache.resolveHostUrl(row.hostId) : null;
		}).then((runs) => {
			if (runs.length === 0) return archive();
			const names = runs.map(({ name }) => name);
			setQuestions((current) => [...current, { runs, names, archive }]);
		});
	}, [
		head,
		shift,
		archiveWorkspaces,
		archiveCloudWorkspace,
		cloudWorkspaces,
		findWorkspace,
		cache,
	]);

	return (
		<ArchiveActiveRunsDialog
			names={question?.names ?? null}
			onCancel={closeQuestion}
			onKeepTraining={() => {
				question?.archive();
				closeQuestion();
			}}
			onStop={() => {
				if (!question) return;
				closeQuestion();
				cancelActiveRuns(question.runs).then(question.archive, (error) =>
					toast.error(t({ message: "Could not stop the training runs" }), {
						description: errorMessage(error),
					}),
				);
			}}
		/>
	);
}
