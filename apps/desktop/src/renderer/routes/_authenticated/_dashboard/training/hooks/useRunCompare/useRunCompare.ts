import { useLingui } from "@lingui/react/macro";
import { toast } from "@superset/ui/sonner";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { RUN_COLORS } from "../../constants";

const MAX_COMPARED = RUN_COLORS.length;

/** Adds runs to the comparison on screen. The address holds it; only a lone first pick lives here. */
export function useRunCompare({
	comparedIds,
	openRunId,
}: {
	comparedIds: string[];
	openRunId: string | null;
}) {
	const { t } = useLingui();
	const navigate = useNavigate();
	const [firstPick, setFirstPick] = useState<string | null>(null);
	const picked =
		comparedIds.length > 0 ? comparedIds : firstPick ? [firstPick] : [];

	const openRun = (runId: string) =>
		void navigate({
			to: "/training/$runId",
			params: { runId },
			replace: true,
		});

	const toggle = (runId: string) => {
		const base =
			picked.length > 0
				? picked
				: openRunId && openRunId !== runId
					? [openRunId]
					: [];
		const next = base.includes(runId)
			? base.filter((id) => id !== runId)
			: [...base, runId];
		if (next.length > MAX_COMPARED) {
			toast(t`Compare up to ${MAX_COMPARED} runs at a time`);
			return;
		}
		if (next.length > 1) {
			setFirstPick(null);
			void navigate({
				to: "/training/compare",
				search: { runs: next.join(",") },
				replace: comparedIds.length > 0,
			});
			return;
		}
		const [only] = next;
		if (comparedIds.length > 0 && only) openRun(only);
		else setFirstPick(only ?? null);
	};

	const clear = () => {
		setFirstPick(null);
		const [first] = comparedIds;
		if (first) openRun(first);
	};

	return { picked, toggle, clear };
}
