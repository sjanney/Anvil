import type { RunMetricSample } from "@anvil/core";
import { isTrainedTokens } from "../runMetrics";

const VALIDATION =
	/^(eval|val|valid|validation|test|held_?out)(_|\/|\b).*loss$/i;
const TRAINING = /^(train(ing)?[_/])?loss$/i;
const MIN_CHECKS = 4;
/** Smaller changes than this share of the best value are noise. */
const NOISE = 0.01;

export const isTrainingLoss = (key: string) => TRAINING.test(key);

const keyOf = (samples: readonly RunMetricSample[], pattern: RegExp) =>
	samples
		.flatMap(({ values }) => Object.keys(values))
		.find((key) => pattern.test(key));

const curve = (samples: readonly RunMetricSample[], key: string | undefined) =>
	key === undefined
		? []
		: samples.flatMap(({ step, seconds, values }) => {
				const value = values[key];
				return value === undefined || !Number.isFinite(value)
					? []
					: [{ step, value, ...(seconds !== undefined && { seconds }) }];
			});

/** The training and validation loss as two series that share one metric, so a chart can draw both. */
export function lossCurves(samples: readonly RunMetricSample[]): {
	training: RunMetricSample[];
	validation: RunMetricSample[];
} | null {
	const trainingKey = keyOf(samples, TRAINING);
	const validationKey = keyOf(samples, VALIDATION);
	if (!trainingKey || !validationKey) return null;
	return {
		training: samples.map(({ values, ...at }) => {
			const {
				[trainingKey]: loss,
				[validationKey]: _validation,
				...rest
			} = values;
			return { ...at, values: loss === undefined ? rest : { ...rest, loss } };
		}),
		validation: samples.flatMap(({ values, ...at }) => {
			const loss = values[validationKey];
			if (loss === undefined || !Number.isFinite(loss)) return [];
			// The chart can use them as its axis.
			const tokens = Object.entries(values).filter(([key]) =>
				isTrainedTokens(key),
			);
			return [{ ...at, values: { ...Object.fromEntries(tokens), loss } }];
		}),
	};
}

export type FitSignal =
	| { kind: "overfitting"; bestStep: number; bestValue: number }
	| { kind: "healthy" };

/** Says if the model started to memorize: validation loss rises from its best while training loss still falls. */
export function fitSignal(
	samples: readonly RunMetricSample[],
): FitSignal | null {
	const training = curve(samples, keyOf(samples, TRAINING));
	const validation = curve(samples, keyOf(samples, VALIDATION));
	const last = validation.at(-1);
	const lastTraining = training.at(-1);
	if (validation.length < MIN_CHECKS || !last || !lastTraining) return null;
	const best = validation.reduce((a, b) => (b.value < a.value ? b : a));
	if (last.value - best.value <= Math.abs(best.value) * NOISE)
		return { kind: "healthy" };
	const trainingAtBest = training.findLast(({ step }) => step <= best.step);
	return trainingAtBest && lastTraining.value < trainingAtBest.value
		? { kind: "overfitting", bestStep: best.step, bestValue: best.value }
		: null;
}

/** The validation loss that belongs to a checkpoint such as `step-400`. */
export function validationAt(
	samples: readonly RunMetricSample[],
	checkpoint: string,
): number | null {
	const step = Number(/(\d+)$/.exec(checkpoint)?.[1] ?? Number.NaN);
	return (
		curve(samples, keyOf(samples, VALIDATION)).find(
			(entry) => entry.step === step,
		)?.value ?? null
	);
}
