import { LogError, type LogFormat, type LoggedRun } from "./types";

const STATUSES = new Set(["keep", "discard", "crash"]);

/** `results.tsv`: commit, the metric, memory, status and description, split by tabs. */
export const autoresearchFormat: LogFormat = {
	name: "autoresearch",
	detect: (text) => {
		const header = text.split(/\r?\n/, 1)[0]?.split("\t") ?? [];
		return header[0]?.trim() === "commit" && header.includes("status");
	},
	parse: (text) => {
		const [headerLine = "", ...lines] = text.split(/\r?\n/);
		const header = headerLine.split("\t").map((cell) => cell.trim());
		const statusColumn = header.indexOf("status");
		const metric = header[1];
		if (header[0] !== "commit" || statusColumn < 0 || !metric)
			throw new LogError(
				"This is not a results.tsv: the first line must start with commit, then the metric, and have a status column.",
			);
		const descriptionColumn = header.indexOf("description");
		const runs = lines.flatMap((line): LoggedRun[] => {
			if (!line.trim()) return [];
			const cells = line.split("\t");
			const status = cells[statusColumn]?.trim() ?? "";
			if (!STATUSES.has(status)) return [];
			const value = Number(cells[1]);
			return [
				{
					commit: cells[0]?.trim() ?? "",
					// A crash is written as 0.000000.
					value: status === "crash" || !Number.isFinite(value) ? null : value,
					status: status as LoggedRun["status"],
					description:
						descriptionColumn < 0
							? ""
							: cells.slice(descriptionColumn).join(" ").trim(),
					seconds: null,
				},
			];
		});
		return {
			format: "autoresearch",
			metric,
			direction: null,
			runs,
			command: "uv run train.py",
			copies: [],
		};
	},
};
