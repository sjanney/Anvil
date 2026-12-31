import { isEvaluation } from "@anvil/core";
import type { RunRecord } from "../../../../../../../types";
import { metricDirection } from "../../../../../../../utils/bestRunByMetric";
import {
	fitSignal,
	isTrainingLoss,
	lossCurves,
} from "../../../../../../../utils/lossCurves";

export type RunHint =
	| { kind: "onlyTraining" }
	| { kind: "fewHeldOut"; rows: number }
	| { kind: "manyLeftOut"; share: number }
	| { kind: "overfitting"; bestStep: number }
	| { kind: "stillImproving" }
	| { kind: "noProgress" };

const MIN_CHECKS = 4;
const FEW_ROWS = 50;
const MANY_LEFT_OUT = 0.1;
/** A change of the validation loss that counts, as a share of its value. */
const CLEAR = 0.02;
const FLAT = 0.01;
/** The host sends the last 600 points, so a longer run lost its start. */
const MAX_SAMPLES = 600;

/** What is uncertain about a finished run, then what to try. Facts of this run only. */
export function runHints(
	run: Pick<RunRecord, "status" | "configuration" | "progress"> & {
		artifacts: { metrics?: Readonly<Record<string, number>> | null };
	},
): RunHint[] {
	if (run.status !== "succeeded" || isEvaluation(run)) return [];
	const samples = run.progress?.samples ?? [];
	const report = run.progress?.dataReport;
	const hints: RunHint[] = [];

	const judged = [
		...Object.keys(run.artifacts.metrics ?? {}),
		...samples.flatMap(({ values }) => Object.keys(values)),
	].filter((key) => metricDirection(key) !== null);
	if (judged.length > 0 && judged.every(isTrainingLoss))
		hints.push({ kind: "onlyTraining" });
	if (report && report.held_out > 0 && report.held_out < FEW_ROWS)
		hints.push({ kind: "fewHeldOut", rows: report.held_out });
	if (report) {
		const leftOut = Object.values(report.skipped).reduce((a, b) => a + b, 0);
		const share = leftOut / (leftOut + report.used + report.held_out);
		if (share > MANY_LEFT_OUT) hints.push({ kind: "manyLeftOut", share });
	}

	const losses = (lossCurves(samples)?.validation ?? []).map(
		({ values }) => values.loss ?? 0,
	);
	const first = losses[0];
	const last = losses.at(-1);
	if (losses.length < MIN_CHECKS || first === undefined || last === undefined)
		return hints;
	const fit = fitSignal(samples);
	if (fit?.kind === "overfitting") {
		hints.push({ kind: "overfitting", bestStep: fit.bestStep });
		return hints;
	}
	const earlier = losses.slice(0, -Math.ceil(losses.length / 4));
	if (
		samples.length < MAX_SAMPLES &&
		Math.min(...losses) >= first - Math.abs(first) * FLAT
	)
		hints.push({ kind: "noProgress" });
	else if (last < Math.min(...earlier) - Math.abs(last) * CLEAR)
		hints.push({ kind: "stillImproving" });
	return hints;
}
