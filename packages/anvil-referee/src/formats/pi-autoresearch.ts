import {
	LogError,
	type LogFormat,
	type LoggedRun,
	type LoopLog,
} from "./types";

type Entry = Record<string, unknown>;

function parseLine(line: string): Entry | null {
	try {
		const value: unknown = JSON.parse(line);
		return value && typeof value === "object" && !Array.isArray(value)
			? (value as Entry)
			: null;
	} catch {
		return null;
	}
}

const isConfig = (entry: Entry) => entry.type === "config";
const isRun = (entry: Entry) => typeof entry.run === "number";

/**
 * `.auto/log.jsonl`: config lines, then one line for each run. A config line
 * starts a new segment unless `resetBaseline` is false. Only the last segment
 * counts, because its baseline is the one that its runs were compared with.
 */
export const piAutoresearchFormat: LogFormat = {
	name: "pi-autoresearch",
	detect: (text, fileName) =>
		fileName.endsWith(".jsonl") &&
		text.split(/\r?\n/).some((line) => {
			const entry = parseLine(line);
			return !!entry && (isConfig(entry) || isRun(entry));
		}),
	parse: (text) => {
		let metric = "metric";
		let direction: LoopLog["direction"] = "min";
		let segment: { run: number; entry: LoggedRun; ignored: boolean }[] = [];
		for (const line of text.split(/\r?\n/)) {
			const entry = parseLine(line);
			if (!entry) continue;
			if (isConfig(entry)) {
				if (typeof entry.metricName === "string") metric = entry.metricName;
				if (entry.bestDirection === "higher") direction = "max";
				if (entry.bestDirection === "lower") direction = "min";
				if (entry.resetBaseline !== false && segment.length > 0) segment = [];
				continue;
			}
			if (entry.type === "ignore" || entry.type === "unignore") {
				const target = segment.find(({ run }) => run === entry.run);
				if (target) target.ignored = entry.type === "ignore";
				continue;
			}
			if (!isRun(entry)) continue;
			const status =
				entry.status === "discard"
					? "discard"
					: entry.status === "crash" || entry.status === "checks_failed"
						? "crash"
						: "keep";
			const value =
				typeof entry.metric === "number" && Number.isFinite(entry.metric)
					? entry.metric
					: null;
			const timing = entry.timing as { runSeconds?: unknown } | undefined;
			segment.push({
				run: entry.run as number,
				ignored: false,
				entry: {
					commit: typeof entry.commit === "string" ? entry.commit : "",
					value: status === "crash" ? null : value,
					status,
					description:
						typeof entry.description === "string" ? entry.description : "",
					seconds:
						typeof timing?.runSeconds === "number" ? timing.runSeconds : null,
				},
			});
		}
		if (segment.length === 0) throw new LogError("The log has no runs.");
		return {
			format: "pi-autoresearch",
			metric,
			direction,
			runs: segment.filter(({ ignored }) => !ignored).map(({ entry }) => entry),
			command: "bash .auto/measure.sh",
			copies: [".auto/measure.sh"],
		};
	},
};
