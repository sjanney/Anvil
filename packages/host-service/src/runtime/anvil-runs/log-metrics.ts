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
const STEP = /\b(?:step|iter(?:ation)?)s?\s*[:=#[]?\s*(\d+)/i;
const EPOCH = /\bepoch\s*[:=#[]?\s*(\d+)/i;
const NAMED_VALUE = new RegExp(
	`((?:[a-z]+[ _])?(?:loss|accuracy|acc|perplexity|reward|f1))\\s*[:=]?\\s*(${NUMBER})(?![\\w.])`,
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

/** Reads metrics from what Trainer, MLX and ordinary training loops print. */
export class LogMetrics {
	private rest = "";
	private bar = { done: 0, total: 0 };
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
		const step = STEP.exec(line)?.[1] ?? EPOCH.exec(line)?.[1];
		if (step === undefined) return;
		const values = [...line.matchAll(NAMED_VALUE)].map(
			([, name = "", value = ""]) =>
				[name.toLowerCase().replaceAll(" ", "_"), toNumber(value)] as const,
		);
		this.add(Number(step), Object.fromEntries(values));
	}

	private readTrainerLog(log: string) {
		const values = Object.fromEntries(
			[...log.matchAll(TRAINER_VALUE)].map(([, name = "", value = ""]) => [
				name,
				toNumber(value),
			]),
		);
		this.add(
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
