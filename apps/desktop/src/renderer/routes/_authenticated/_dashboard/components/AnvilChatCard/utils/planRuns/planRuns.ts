import {
	MAX_PLANNED_SEEDS,
	type RunSpec,
	unusedSeeds,
	wantsGpu,
	withArguments,
} from "@anvil/core";
import { runArguments } from "renderer/routes/_authenticated/_dashboard/training/utils/runArguments";

const LENGTH_FLAG =
	/^--(?:(?:max|num|train)[-_])?(?:steps|iters|iterations|epochs)$/;

export const MAX_PLAN_SLOTS = 4 * MAX_PLANNED_SEEDS;

export interface PlanBase {
	id: string;
	spec: RunSpec;
	startedAt: number | null;
	finishedAt: number | null;
	status: string;
}

export interface PlannedRun {
	baseId: string;
	name: string;
	seed: number;
	args: string[];
	gpus: number;
	/** Null when the run it repeats did not finish. */
	estimatedMs: number | null;
}

const MAX_NAME = 120;

function estimate(base: PlanBase, args: readonly string[]): number | null {
	if (base.status !== "succeeded" || !base.startedAt || !base.finishedAt)
		return null;
	const took = base.finishedAt - base.startedAt;
	const was = runArguments(base.spec.args);
	const now = runArguments(args);
	for (const [flag, value] of now) {
		if (!flag || !LENGTH_FLAG.test(flag)) continue;
		const ratio = Number(value) / Number(was.get(flag));
		if (Number.isFinite(ratio) && ratio > 0) return took * ratio;
		if (was.get(flag) !== value) return null;
	}
	return took;
}

export function planRuns(
	bases: readonly PlanBase[],
	{ seeds, args }: { seeds: number; args: Readonly<Record<string, string>> },
	history: readonly { spec: RunSpec }[],
): PlannedRun[] {
	return bases.flatMap((base) => {
		const next = withArguments(base.spec.args, args);
		const isChanged = next.join("\0") !== base.spec.args.join("\0");
		const repeats = [base, ...history].filter(
			({ spec }) =>
				spec.command === base.spec.command &&
				spec.args.join("\0") === next.join("\0"),
		);
		const changes = Object.entries(args)
			.map(([flag, value]) => `${flag.replace(/^-+/, "")} ${value}`)
			.join(", ");
		return unusedSeeds(
			repeats.map(({ spec }) => spec),
			seeds,
		).map((seed) => ({
			baseId: base.id,
			name: (isChanged
				? `${base.spec.name} (${changes})`
				: base.spec.name
			).slice(0, MAX_NAME),
			seed,
			args: next,
			gpus: wantsGpu(base.spec)
				? (base.spec.gpuCount ?? base.spec.gpuIds.length)
				: 0,
			estimatedMs: estimate(base, next),
		}));
	});
}

/** CPU runs go one at a time. GPU runs go side by side on the GPUs that exist. */
export function planDuration(
	runs: readonly PlannedRun[],
	gpuCount: number,
): { doneInMs: number; computeMs: number } | null {
	const times = runs.map(({ estimatedMs }) => estimatedMs);
	if (!runs.length || times.some((time) => time === null)) return null;
	const perRun = Math.max(...runs.map(({ gpus }) => gpus));
	const lanes = Array.from(
		{ length: perRun ? Math.max(1, Math.floor(gpuCount / perRun)) : 1 },
		() => 0,
	);
	for (const time of times) {
		const free = lanes.indexOf(Math.min(...lanes));
		lanes[free] = (lanes[free] ?? 0) + (time ?? 0);
	}
	return {
		doneInMs: Math.max(...lanes),
		computeMs: times.reduce<number>((sum, time) => sum + (time ?? 0), 0),
	};
}
