import { expect, test } from "bun:test";
import type { Charge } from "@anvil/core";
import { costsCsv } from "./costsCsv";

test("quotes every field and disarms cells that look like formulas", () => {
	const names = ['=HYPERLINK("x")', "+1", "-1", "@SUM(A1)", 'a "b", c'];
	const csv = costsCsv(
		names.map((runName) => ({
			runId: "id",
			runName,
			projectId: "p",
			provider: "runpod",
			gpuType: "A100",
			startedBy: "user",
			startedAt: 0,
			finishedAt: null,
			usdPerHour: 1,
			usd: 0.5,
			confirmed: false,
		})) satisfies Charge[],
		{ projectNames: new Map(), now: 120_000 },
	);
	const [, ...rows] = csv.split("\r\n");
	expect(rows.map((row) => row.split(",")[1])).toEqual([
		`"'=HYPERLINK(""x"")"`,
		`"'+1"`,
		`"'-1"`,
		`"'@SUM(A1)"`,
		`"a ""b""`,
	]);
	expect(rows[0]).toEndWith('"2","1","0.5","no"');
});
