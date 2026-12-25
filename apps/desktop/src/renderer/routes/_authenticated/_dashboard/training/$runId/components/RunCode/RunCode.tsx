import { errorMessage } from "@superset/i18n/errors";
import { useState } from "react";
import { useRunHistory } from "../../../hooks/useRunHistory";
import type { RunRecord } from "../../../types";
import { RunCodeView } from "./components/RunCodeView";
import { useCodeDiff } from "./hooks/useCodeDiff";
import { useSavedFiles } from "./hooks/useSavedFiles";
import { codeBaselines } from "./utils/codeBaselines";

/** What changed from an earlier run to this one: code, settings, data and packages. */
export function RunCode({ run }: { run: RunRecord }) {
	const [chosenId, setChosenId] = useState<string | null>(null);
	const { options, start } = codeBaselines(run, useRunHistory());
	const baseline = options.find(({ id }) => id === chosenId) ?? start;
	const hasCode = !!run.provenance?.snapshot;
	const diff = useCodeDiff(run.id, hasCode ? baseline?.id : undefined);
	const savedFiles = useSavedFiles(run.id, hasCode);
	return (
		<RunCodeView
			run={run}
			options={options}
			baseline={baseline && { ...baseline, provenance: diff.data?.baseline }}
			savedFiles={savedFiles.data ?? undefined}
			patch={diff.data?.patch}
			error={diff.error ? errorMessage(diff.error) : null}
			onChooseBaseline={setChosenId}
		/>
	);
}
