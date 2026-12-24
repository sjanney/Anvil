import { cn } from "@superset/ui/utils";
import { useTrainingTemplates } from "renderer/routes/_authenticated/_dashboard/hooks/useTrainingTemplates";
import { useRunCurves } from "renderer/routes/_authenticated/_dashboard/training/hooks/useRunCurves";
import type { TrainingRunRow } from "renderer/routes/_authenticated/_dashboard/training/types";
import { RecentRunRows } from "./components/RecentRunRows";
import { TemplateRows } from "./components/TemplateRows";

const MAX_RUNS = 4;

/** Ways to begin, under an empty composer. They step aside for the user's own words. */
export function StartLists({
	draft,
	runs,
	onPick,
	onPreview,
}: {
	/** What the composer holds now. */
	draft: string;
	runs: readonly TrainingRunRow[];
	onPick: (prompt: string) => void;
	onPreview: (prompt: string | null) => void;
}) {
	const templates = useTrainingTemplates();
	const recent = runs
		.toSorted((a, b) => b.createdAt - a.createdAt)
		.slice(0, MAX_RUNS);
	const curves = useRunCurves(recent.map(({ id }) => id));
	const written = draft.trim();
	const isAway =
		written !== "" && !templates.some(({ prompt }) => prompt === written);
	return (
		<div
			inert={isAway}
			className={cn(
				"grid grid-cols-1 gap-x-7 gap-y-5 transition-[opacity,translate,visibility] duration-200 ease-out motion-reduce:transition-[opacity,visibility]",
				recent.length > 0 && "@min-[34rem]:grid-cols-2",
				isAway &&
					"invisible translate-y-1.5 opacity-0 motion-reduce:translate-y-0",
			)}
		>
			<TemplateRows
				isWide={recent.length === 0}
				picked={written}
				templates={templates}
				onPick={onPick}
				onPreview={onPreview}
			/>
			{recent.length > 0 && <RecentRunRows curves={curves} runs={recent} />}
		</div>
	);
}
