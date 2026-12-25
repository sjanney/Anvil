import { appendFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readOutputMetricLine } from "@anvil/core";

export const LOG_METRICS_FILE = "log-metrics.jsonl";
/** The last value of each `METRIC name=value` or `name: value` line that a run printed. */
export const PRINTED_METRICS_FILE = "printed-metrics.json";

const NUMBER = String.raw`[-+]?(?:\d+\.?\d*(?:e[-+]?\d+)?|\.\d+|nan|inf(?:inity)?)`;
const TRAINER_LOG = /\{[^{}]*'(?:eval_)?loss'[^{}]*\}/g;
const TRAINER_VALUE = new RegExp(`'([\\w./-]+)'\\s*:\\s*'?(${NUMBER})'?`, "gi");
const PROGRESS_BAR = /^\s*\d+%\|[^|]*\|\s*(\d+)\/(\d+)\s*\[/;
/** Any bar, also one with a name in front, the values in it, and text printed after it. */
const NAMED_BAR = /^([^|]*?)\d+%\|[^|]*\|\s*(\d+)\/(\d+)\s*\[([^\]]*)\]?(.*)/;
const EVALUATION = /\b(?:val|valid|validat\w*|eval\w*|test\w*|sanity)\b/i;
/** A bar redraws many times each second. This is enough for a chart. */
const POINTS_PER_BAR = 200;
const JSON_LOG = /\{.*"[^"]*(?:loss|acc|perplexity|reward|f1)[^"]*"\s*:.*\}/i;
const JSON_STEPS = ["step", "global_step", "iteration", "iter"];
const STEP = /\b(?:step|iter(?:ation)?)s?\s*[:=#[]?\s*(\d+)/i;
const EPOCH = /\bepoch\s*[:=#[]?\s*(\d+)/i;
const NAMED_VALUE = new RegExp(
	`((?:[a-z]+[ _/])?(?:loss|accuracy|acc|perplexity|reward|f1))\\s*[:=]?\\s*(${NUMBER})(?![\\w.])`,
	"gi",
);
const TIMING = /_runtime$|_per_second$|^(epoch|step|total_flos)$/;
const MAX_LINE = 4096;

function toNumber(text: string) {
	const value = text.toLowerCase();
	if (value.includes("nan")) return Number.NaN;
	if (value.includes("inf"))
		return value.startsWith("-")
			? Number.NEGATIVE_INFINITY
			: Number.POSITIVE_INFINITY;
	return Number(text);
}

function namedValues(text: string): Record<string, number> {
	return Object.fromEntries(
		[...text.matchAll(NAMED_VALUE)].map(([, name = "", value = ""]) => [
			name.toLowerCase().replaceAll(" ", "_"),
			toNumber(value),
		]),
	);
}

/** Reads metrics from what Trainer, MLX and ordinary training loops print. */
export class LogMetrics {
	private rest = "";
	private bar = { done: 0, total: 0 };
	private drawn = { done: 0, total: 0 };
	private hasSteps = false;
	private last = 0;
	private offset = 0;
	private pending = "";
	private printed = new Map<string, number>();
	private printedChanged = false;

	constructor(private readonly runDir: string) {}

	read(chunk: string) {
		const lines = (this.rest + chunk).split(/[\r\n]+/);
		this.rest = (lines.pop() ?? "").slice(-MAX_LINE);
		for (const line of lines) this.readLine(line.slice(0, MAX_LINE));
	}

	private readLine(line: string) {
		const printed = readOutputMetricLine(line);
		if (printed) {
			this.printed.set(...printed);
			this.printedChanged = true;
		}
		const bar = PROGRESS_BAR.exec(line);
		// Evaluation shows a second, shorter bar.
		if (bar && Number(bar[2]) >= this.bar.total)
			this.bar = { done: Number(bar[1]), total: Number(bar[2]) };
		const logs = line.match(TRAINER_LOG);
		if (logs) {
			for (const log of logs) this.readTrainerLog(log);
			return;
		}
		if (this.readBar(line) || this.readJson(line)) return;
		const step = STEP.exec(line)?.[1];
		if (step !== undefined) this.addStep(Number(step), namedValues(line));
		// Once steps are known, the number of an epoch is not a place on their axis.
		else if (this.hasSteps && EPOCH.test(line))
			this.add(this.last - this.offset, namedValues(line));
		else {
			const epoch = EPOCH.exec(line)?.[1];
			if (epoch !== undefined) this.add(Number(epoch), namedValues(line));
		}
	}

	private readBar(line: string) {
		const [match, name = "", doneText, totalText, beside = "", after = ""] =
			NAMED_BAR.exec(line) ?? [];
		if (match === undefined) return false;
		if (after.trim()) this.readLine(after);
		const done = Number(doneText);
		const total = Number(totalText);
		const values = namedValues(beside);
		if (EVALUATION.test(name) || Object.keys(values).length === 0) return true;
		const isSameBar = total === this.drawn.total && done >= this.drawn.done;
		const moved = done - this.drawn.done;
		if (
			isSameBar &&
			(moved === 0 || (moved < total / POINTS_PER_BAR && done < total))
		)
			return true;
		this.drawn = { done, total };
		this.addStep(done, values);
		return true;
	}

	private readJson(line: string) {
		const text = JSON_LOG.exec(line)?.[0];
		if (!text) return false;
		try {
			// Python writes NaN and Infinity, which JSON does not have.
			const record: Record<string, unknown> = JSON.parse(
				text.replace(/:\s*(NaN|-?Infinity)(?=\s*[,}])/g, ':"$1"'),
			);
			const step = JSON_STEPS.map((name) => record[name]).find(
				(value) => Number.isSafeInteger(value) && Number(value) >= 0,
			);
			if (step === undefined) return false;
			const values = Object.entries(record).flatMap(([name, value]) => {
				if (JSON_STEPS.includes(name) || TIMING.test(name)) return [];
				if (typeof value === "number") return [[name, value] as const];
				return value === "NaN" || value === "Infinity" || value === "-Infinity"
					? [[name, Number(value)] as const]
					: [];
			});
			this.addStep(Number(step), Object.fromEntries(values));
			return true;
		} catch {
			return false;
		}
	}

	private addStep(step: number, values: Record<string, number>) {
		if (Object.keys(values).length > 0) this.hasSteps = true;
		this.add(step, values);
	}

	private readTrainerLog(log: string) {
		const values = Object.fromEntries(
			[...log.matchAll(TRAINER_VALUE)].map(([, name = "", value = ""]) => [
				name,
				toNumber(value),
			]),
		);
		this.addStep(
			values.step ?? (this.bar.done || this.last + 1),
			Object.fromEntries(
				Object.entries(values).filter(([name]) => !TIMING.test(name)),
			),
		);
	}

	private add(step: number, values: Record<string, number>) {
		if (Object.keys(values).length === 0) return;
		// Loops often count steps from zero again in each epoch.
		if (step + this.offset < this.last) this.offset = this.last;
		this.last = step + this.offset;
		// JSON has no NaN, so readers skip that sample, but the watchdog sees it.
		const fields = Object.entries({ step: this.last, ...values }).map(
			([name, value]) => `${JSON.stringify(name)}: ${value}`,
		);
		this.pending += `{${fields.join(", ")}}\n`;
	}

	flush() {
		this.flushPrinted();
		if (!this.pending) return;
		try {
			appendFileSync(join(this.runDir, LOG_METRICS_FILE), this.pending);
		} catch {
			// The chart is optional. The run is not.
		}
		this.pending = "";
	}

	private flushPrinted() {
		if (!this.printedChanged) return;
		this.printedChanged = false;
		const file = join(this.runDir, PRINTED_METRICS_FILE);
		try {
			writeFileSync(
				`${file}.partial`,
				JSON.stringify(Object.fromEntries(this.printed)),
			);
			renameSync(`${file}.partial`, file);
		} catch {
			// The run goes on without them.
		}
	}

	end() {
		this.read("\n");
		this.flush();
	}
}

/** Trainer saves its exact history with each checkpoint. It replaces what the log showed. */
export function saveTrainerHistory(runDir: string, history: unknown) {
	if (!Array.isArray(history)) return;
	const lines = history.flatMap((entry: Record<string, unknown>) => {
		const values = Object.entries(entry).filter(
			([name, value]) => typeof value === "number" && !TIMING.test(name),
		);
		const isSummary = "train_runtime" in entry;
		return typeof entry.step === "number" && values.length > 0 && !isSummary
			? [JSON.stringify({ step: entry.step, ...Object.fromEntries(values) })]
			: [];
	});
	if (lines.length > 0)
		writeFileSync(join(runDir, LOG_METRICS_FILE), `${lines.join("\n")}\n`);
}
