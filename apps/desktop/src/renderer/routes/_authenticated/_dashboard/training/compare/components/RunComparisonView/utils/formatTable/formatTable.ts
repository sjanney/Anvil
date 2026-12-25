export type TableFormat = "csv" | "markdown" | "latex";

const LATEX_SIGNS: Record<string, string> = {
	"\\": "\\textbackslash{}",
	"~": "\\textasciitilde{}",
	"^": "\\textasciicircum{}",
};

/** A spreadsheet reads a cell that starts with one of these as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, " ");

const CELL: Record<TableFormat, (text: string) => string> = {
	csv: (text) => {
		const isFormula = FORMULA_START.test(text) && Number.isNaN(Number(text));
		const safe = isFormula ? `'${text}` : text;
		return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
	},
	markdown: (text) => oneLine(text).replace(/[\\|]/g, "\\$&"),
	latex: (text) =>
		oneLine(text)
			.replace(/[\\~^&%$#_{}]/g, (sign) => LATEX_SIGNS[sign] ?? `\\${sign}`)
			// Two hyphens would become one dash.
			.replaceAll("--", "-{}-"),
};

/** Writes a table, with its first row as the head. */
export function formatTable(rows: string[][], format: TableFormat) {
	const [head = [], ...body] = rows.map((row) => row.map(CELL[format]));
	if (format === "csv")
		return [head, ...body].map((row) => row.join(",")).join("\n");
	if (format === "markdown")
		return [head, head.map(() => "---"), ...body]
			.map((row) => `| ${row.join(" | ")} |`)
			.join("\n");
	const line = (row: string[]) => `${row.join(" & ")} \\\\`;
	return [
		`\\begin{tabular}{${"l".repeat(head.length)}}`,
		"\\hline",
		line(head),
		"\\hline",
		...body.map(line),
		"\\hline",
		"\\end{tabular}",
	].join("\n");
}
