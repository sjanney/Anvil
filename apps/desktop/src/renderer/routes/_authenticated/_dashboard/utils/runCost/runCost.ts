import type { Charge, RunPlace } from "@anvil/core";

const HOUR_MS = 60 * 60_000;

export interface RunCost {
	usd: number;
	/** True until the bill of the provider confirms the amount. */
	isEstimate: boolean;
}

/** What a run cost so far. Null for a free place, or when nothing says. */
export function runCost(
	run: {
		id: string;
		place?: RunPlace | null;
		usdPerHour?: number | null;
		billedUsd?: number | null;
		startedAt: number | null;
		finishedAt: number | null;
	},
	charges: readonly Charge[],
	now: number,
): RunCost | null {
	if (run.place?.kind !== "provider") return null;
	const charge = charges.find(({ runId }) => runId === run.id);
	if (charge) return { usd: charge.usd, isEstimate: !charge.confirmed };
	if (typeof run.billedUsd === "number")
		return { usd: run.billedUsd, isEstimate: true };
	if (!run.usdPerHour || run.startedAt === null) return null;
	const hours = ((run.finishedAt ?? now) - run.startedAt) / HOUR_MS;
	return { usd: run.usdPerHour * Math.max(0, hours), isEstimate: true };
}
