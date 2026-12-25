import { expect, test } from "bun:test";
import { formatTable } from "./formatTable";

const rows = [
	["run", "--rank", "eval_loss"],
	['A, "best" | 50%', "16", "-1.1842"],
];

test("signs with a meaning in the format stay plain text", () => {
	expect(formatTable(rows, "csv")).toBe(
		`run,'--rank,eval_loss\n"A, ""best"" | 50%",16,-1.1842`,
	);
	expect(formatTable(rows, "markdown")).toBe(
		'| run | --rank | eval_loss |\n| --- | --- | --- |\n| A, "best" \\| 50% | 16 | -1.1842 |',
	);
	expect(formatTable(rows, "latex").split("\n").slice(2, 5)).toEqual([
		"run & -{}-rank & eval\\_loss \\\\",
		"\\hline",
		'A, "best" | 50\\% & 16 & -1.1842 \\\\',
	]);
});
