import { useLingui } from "@lingui/react/macro";
import { metricLabel } from "../../utils/runMetrics";
import type { RunSort } from "../../utils/sortRuns";

export function useSortLabel() {
	const { t } = useLingui();
	return (sort: RunSort) => {
		if (sort.by === "metric") return metricLabel(sort.key);
		return { date: t`Date`, duration: t`Duration`, size: t`Size` }[sort.by];
	};
}
