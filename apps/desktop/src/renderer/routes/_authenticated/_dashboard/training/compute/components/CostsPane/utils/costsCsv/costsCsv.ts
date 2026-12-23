import type { Charge } from "@anvil/core";

const MINUTE_MS = 60_000;

/** A spreadsheet reads a cell that starts with one of these as a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

function cell(value: string | number) {
	const text = String(value);
	const safe =
		typeof value === "string" && FORMULA_START.test(text) ? `'${text}` : text;
	return `"${safe.replaceAll('"', '""')}"`;
}

/** Every charge, with numbers and dates that a spreadsheet can read in any language. */
export function costsCsv(
	charges: readonly Charge[],
	{
		projectNames,
		now,
	}: { projectNames: ReadonlyMap<string, string>; now: number },
) {
	const header = [
		"started_at",
		"run",
		"run_id",
		"project",
		"provider",
		"gpu",
		"started_by",
		"minutes",
		"usd_per_hour",
		"usd",
		"confirmed",
	];
	const rows = charges.map((charge) => [
		new Date(charge.startedAt).toISOString(),
		charge.runName,
		charge.runId,
		projectNames.get(charge.projectId) ?? charge.projectId,
		charge.provider,
		charge.gpuType,
		charge.startedBy,
		Math.round(((charge.finishedAt ?? now) - charge.startedAt) / MINUTE_MS),
		charge.usdPerHour,
		Number(charge.usd.toFixed(4)),
		charge.confirmed ? "yes" : "no",
	]);
	return [header, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
}
