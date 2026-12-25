import type { RunRecord } from "../../../../../types";
import { runArguments } from "../../../../../utils/runArguments";

/**
 * One row for each run: its settings, then its results as the run wrote them.
 * Names and numbers are not translated or rounded, so that a script can read them.
 */
export function comparisonTable(
	runs: readonly RunRecord[],
	names: readonly string[],
) {
	const settings = runs.map((run) => {
		const { spec, status, configuration } = run;
		const own = new Map<string, string | undefined>([
			["status", status],
			["model", configuration?.model],
			["dataset", configuration?.dataset],
			["seed", spec.seed?.toString()],
		]);
		const flags = [...runArguments(spec.args)].flatMap(([name, value]) => {
			// The script of a built-in recipe and loose words have no useful name.
			if (name === null || name === "-c") return [];
			const key = name.replace(/^-+/, "");
			if (!own.has(key)) return [[key, value || "true"] as const];
			return own.get(key) === value
				? []
				: [[`${key} (argument)`, value] as const];
		});
		return new Map([...own, ...flags]);
	});
	const settingKeys = [
		...new Set(settings.flatMap((entry) => [...entry.keys()])),
	].filter((key) => settings.some((entry) => entry.get(key) !== undefined));
	const metricKeys = [
		...new Set(runs.flatMap((run) => Object.keys(run.artifacts.metrics ?? {}))),
	].sort();
	return [
		["run", ...settingKeys, ...metricKeys],
		...runs.map((run, index) => [
			names[index] ?? run.spec.name,
			...settingKeys.map((key) => settings[index]?.get(key) ?? ""),
			...metricKeys.map(
				(key) => run.artifacts.metrics?.[key]?.toString() ?? "",
			),
		]),
	];
}
