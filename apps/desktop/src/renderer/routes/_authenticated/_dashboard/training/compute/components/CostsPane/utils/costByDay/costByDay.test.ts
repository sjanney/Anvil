import { expect, test } from "bun:test";
import type { Charge } from "@anvil/core";
import { costByDay, OTHER_SERIES } from "./costByDay";

const monthStart = new Date(2026, 11, 1).getTime();
const at = (day: number) => new Date(2026, 11, day, 15).getTime();
const charge = (projectId: string, usd: number, startedAt: number) =>
	({ projectId, usd, startedAt, startedBy: "agent" }) as Charge;

test("fills every day and puts an earlier run on the first one", () => {
	const { days, series } = costByDay(
		[
			charge("a", 1, new Date(2026, 10, 30).getTime()),
			charge("a", 2, at(3)),
			charge("a", 3, at(3)),
		],
		{ monthStart, now: at(4), group: "starter" },
	);
	expect(days.map(({ values }) => values.agent ?? 0)).toEqual([1, 0, 5, 0]);
	expect(series).toEqual([{ key: "agent", usd: 6 }]);
});

test("folds the smallest projects into one series", () => {
	const { series, days } = costByDay(
		["a", "b", "c", "d", "e", "f"].map((id, index) =>
			charge(id, 10 - index, at(1)),
		),
		{ monthStart, now: at(1), group: "project" },
	);
	expect(series.map(({ key }) => key)).toEqual([
		"a",
		"b",
		"c",
		"d",
		OTHER_SERIES,
	]);
	expect(days[0]?.values[OTHER_SERIES]).toBe(11);
});
