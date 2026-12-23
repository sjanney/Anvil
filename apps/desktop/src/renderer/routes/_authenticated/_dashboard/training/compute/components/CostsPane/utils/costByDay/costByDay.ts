import type { Charge } from "@anvil/core";

export type CostGroup = "starter" | "project" | "provider";

/** More series than this cannot be told apart by color. */
const MOST_SERIES = 4;
export const OTHER_SERIES = "other";

export interface CostSeries {
	/** A starter, a project id, a provider or OTHER_SERIES. */
	key: string;
	usd: number;
}

export interface CostDay {
	at: number;
	values: Record<string, number>;
}

const keyOf = (charge: Charge, group: CostGroup) =>
	group === "starter"
		? charge.startedBy
		: group === "project"
			? charge.projectId
			: charge.provider;

const startOfDay = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/** Each day of the month until now, split by who or what spent the money. */
export function costByDay(
	charges: readonly Charge[],
	{
		monthStart,
		now,
		group,
	}: { monthStart: number; now: number; group: CostGroup },
): { days: CostDay[]; series: CostSeries[] } {
	const totals = new Map<string, number>();
	for (const charge of charges) {
		const key = keyOf(charge, group);
		totals.set(key, (totals.get(key) ?? 0) + charge.usd);
	}
	const ranked = [...totals]
		.map(([key, usd]) => ({ key, usd }))
		.sort((a, b) => b.usd - a.usd);
	const kept =
		ranked.length > MOST_SERIES + 1 ? ranked.slice(0, MOST_SERIES) : ranked;
	const keptKeys = new Set(kept.map(({ key }) => key));
	const rest = ranked.slice(kept.length).reduce((sum, { usd }) => sum + usd, 0);

	const days: CostDay[] = [];
	const end = startOfDay(now);
	for (const day = new Date(startOfDay(monthStart)); day.getTime() <= end; ) {
		days.push({ at: day.getTime(), values: {} });
		day.setDate(day.getDate() + 1);
	}
	const byDay = new Map(days.map((day) => [day.at, day.values]));
	for (const charge of charges) {
		// A run that started last month counts on the first day.
		const values = byDay.get(
			startOfDay(Math.max(charge.startedAt, monthStart)),
		);
		if (!values) continue;
		const own = keyOf(charge, group);
		const key = keptKeys.has(own) ? own : OTHER_SERIES;
		values[key] = (values[key] ?? 0) + charge.usd;
	}
	return {
		days,
		series: rest > 0 ? [...kept, { key: OTHER_SERIES, usd: rest }] : kept,
	};
}
