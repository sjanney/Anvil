import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
	cancelableRunStatuses,
	type ExperimentStart,
	experimentResults,
	isSameWork,
	MINUTE_MS,
	RUN_SECONDS,
	type RunConfiguration,
} from "@anvil/core";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { anvilExperiments, anvilTrainingRuns, type HostDb } from "../../db";
import { readRunMetrics } from "./artifacts";
import { experimentReport } from "./experiment-report";
import type { AnvilTestSets } from "./test-sets";
import { TrainingError } from "./training-error";

export type Experiment = typeof anvilExperiments.$inferSelect;

/** What a run reported, and the time it took. A time that the script reports wins. */
export async function experimentMetrics(
	outputRoot: string,
	run: { id: string; status: string; activeMs: number },
) {
	const metrics = await readRunMetrics(join(outputRoot, run.id));
	if (run.status !== "succeeded" || run.activeMs <= 0) return metrics;
	return { [RUN_SECONDS]: run.activeMs / 1000, ...metrics };
}

const isEvaluation = ({
	configuration,
}: {
	configuration?: RunConfiguration | null;
}) => configuration?.recipe === "evaluation";

type MeasuredRun = {
	row: typeof anvilTrainingRuns.$inferSelect;
	metrics: Record<string, number> | null;
	/** The evaluation that gave the score. */
	evaluationId: string | null;
};

/**
 * Gives each run the score that its last evaluation with the test set of the
 * experiment had. A number of the same name from anywhere else does not count.
 */
function creditScores(
	runs: MeasuredRun[],
	{ testSet, metric }: Pick<Experiment, "testSet" | "metric">,
): MeasuredRun[] {
	if (!testSet) return runs;
	const isScore = ({ row }: MeasuredRun) =>
		isEvaluation(row) && row.configuration?.testSet === testSet;
	const ids = new Set(runs.map(({ row }) => row.id));
	const scores = new Map<string, { id: string; value: number }>();
	const credited = new Set<string>();
	for (const run of runs) {
		const scored = run.row.configuration?.scoredRunId;
		const value = run.metrics?.[metric];
		if (!isScore(run) || !scored || !ids.has(scored)) continue;
		if (run.row.status !== "succeeded" || value === undefined) continue;
		scores.set(scored, { id: run.row.id, value });
		credited.add(run.row.id);
	}
	return runs
		.filter(({ row }) => !credited.has(row.id))
		.map((run) => {
			if (isScore(run)) return run;
			const { [metric]: _, ...others } = run.metrics ?? {};
			const score = scores.get(run.row.id);
			return {
				...run,
				metrics: score ? { ...others, [metric]: score.value } : others,
				evaluationId: score?.id ?? null,
			};
		});
}

function find(db: HostDb, id: string): Experiment {
	const experiment = db
		.select()
		.from(anvilExperiments)
		.where(eq(anvilExperiments.id, id))
		.get();
	if (!experiment)
		throw new TrainingError("NOT_FOUND", "Experiment not found.");
	return experiment;
}

export function experimentBudget(db: HostDb, id: string) {
	const { status, maxRuns, maxMinutes, testSet } = find(db, id);
	const runs = db
		.select({
			status: anvilTrainingRuns.status,
			startedAt: anvilTrainingRuns.startedAt,
			activeMs: anvilTrainingRuns.activeMs,
			configuration: anvilTrainingRuns.configuration,
		})
		.from(anvilTrainingRuns)
		.where(eq(anvilTrainingRuns.experimentId, id))
		.all();
	const usedRuns = runs.filter(
		(run) =>
			(run.startedAt !== null || run.status === "queued") &&
			// It judges a run, so it is not one more try. Its time does count.
			!(testSet && isEvaluation(run)),
	).length;
	const usedMs = runs.reduce((sum, run) => sum + run.activeMs, 0);
	return {
		active: status === "active",
		runsLeft: Math.max(0, maxRuns - usedRuns),
		msLeft: Math.max(0, maxMinutes * MINUTE_MS - usedMs),
	};
}

export function assertExperimentAccepts(
	db: HostDb,
	id: string,
	projectId: string,
	run: { configuration?: RunConfiguration | null } = {},
) {
	const experiment = find(db, id);
	if (experiment.projectId !== projectId)
		throw new TrainingError(
			"PRECONDITION_FAILED",
			"The experiment belongs to another project.",
		);
	const { active, runsLeft, msLeft } = experimentBudget(db, id);
	if (!active)
		throw new TrainingError("PRECONDITION_FAILED", "The experiment has ended.");
	const needsRun = !(experiment.testSet && isEvaluation(run));
	if ((needsRun && runsLeft === 0) || msLeft === 0)
		throw new TrainingError(
			"TOO_MANY_REQUESTS",
			`The experiment has used all of its ${msLeft > 0 ? "runs" : "time"}. Finish it with a conclusion.`,
		);
}

/**
 * After a restart, an agent can forget that it started a run and start it again.
 * Both would give the same number, and the second one uses the budget.
 */
export function assertNoTwin(
	db: HostDb,
	experimentId: string,
	run: Pick<
		typeof anvilTrainingRuns.$inferSelect,
		"id" | "spec" | "provenance" | "place"
	>,
) {
	const setup = ({ id, spec, provenance }: typeof run) => ({
		id,
		spec,
		code: provenance?.code ?? provenance?.tree ?? null,
		// A run that waits, or that just began, reads the same files as this one.
		data: provenance?.data ?? run.provenance?.data ?? null,
	});
	const twin = db
		.select()
		.from(anvilTrainingRuns)
		.where(
			and(
				eq(anvilTrainingRuns.experimentId, experimentId),
				inArray(anvilTrainingRuns.status, cancelableRunStatuses),
			),
		)
		.all()
		.find(
			(other) =>
				isSameWork(setup(other), setup(run)) &&
				isDeepStrictEqual(other.place ?? null, run.place ?? null),
		);
	if (twin)
		throw new TrainingError(
			"CONFLICT",
			`The run ${JSON.stringify(twin.spec.name)} (${twin.id}) of this experiment is ${twin.status} with the same setup, code, data and seed. Wait for it. To measure the noise, start one with another seed.`,
		);
}

/** One run can have a bug in its script. After two, the name is wrong. */
const RUNS_WITHOUT_METRIC = 2;

/** Stops an experiment from using its whole budget on a metric that no run writes. */
export async function assertMetricIsWritten(
	db: HostDb,
	outputRoot: string,
	id: string,
) {
	const { metric, testSet } = find(db, id);
	// The evaluations write it, not the runs.
	if (testSet) return;
	const finished = db
		.select({
			id: anvilTrainingRuns.id,
			status: anvilTrainingRuns.status,
			activeMs: anvilTrainingRuns.activeMs,
			configuration: anvilTrainingRuns.configuration,
		})
		.from(anvilTrainingRuns)
		.where(
			and(
				eq(anvilTrainingRuns.experimentId, id),
				eq(anvilTrainingRuns.status, "succeeded"),
			),
		)
		.all()
		.filter((run) => !isEvaluation(run));
	if (finished.length < RUNS_WITHOUT_METRIC) return;
	const names = new Set<string>();
	for (const run of finished) {
		const metrics = await experimentMetrics(outputRoot, run);
		if (metrics && metric in metrics) return;
		for (const name of Object.keys(metrics ?? {}))
			if (name !== RUN_SECONDS) names.add(name);
	}
	throw new TrainingError(
		"PRECONDITION_FAILED",
		`${finished.length} runs of this experiment finished, and none wrote the metric ${JSON.stringify(metric)}. ${
			names.size > 0
				? `They wrote: ${[...names].sort().slice(0, 20).join(", ")}.`
				: "They wrote no metrics."
		} Finish this experiment, and start one with a metric that the runs write.`,
	);
}

export class AnvilExperiments {
	constructor(
		private readonly db: HostDb,
		private readonly outputRoot: string,
		private readonly cancelRun: (id: string, by?: string) => unknown,
		private readonly testSets: AnvilTestSets,
	) {}

	start(
		projectId: string,
		workspaceId: string | undefined,
		{ testSet, metric, direction, ...input }: ExperimentStart,
	) {
		const goal = testSet
			? this.scoreOf(testSet, { metric, direction })
			: { metric, direction };
		if (!goal.metric || !goal.direction)
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Give a metric and a direction, or a test set.",
			);
		return this.db
			.insert(anvilExperiments)
			.values({
				...input,
				...goal,
				metric: goal.metric,
				direction: goal.direction,
				id: randomUUID(),
				projectId,
				workspaceId,
				status: "active",
				createdAt: Date.now(),
			})
			.returning()
			.get();
	}

	/** The version that is the newest now judges all runs of the experiment. */
	private scoreOf(
		ref: string,
		given: Pick<ExperimentStart, "metric" | "direction">,
	) {
		const { name, version, scoring } = this.testSets.get(ref);
		const metric = `${scoring}_match`;
		if ((given.metric && given.metric !== metric) || given.direction === "min")
			throw new TrainingError(
				"PRECONDITION_FAILED",
				`The test set ${name} gives the metric ${metric}, and higher is better. Leave the metric and the direction out.`,
			);
		return {
			metric,
			direction: "max" as const,
			testSet: `${name}@${version}`,
		};
	}

	/** The active experiment that waits for this score of a run. */
	judgedBy(runId: string, testSet: string) {
		const id = this.db
			.select({ experimentId: anvilTrainingRuns.experimentId })
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.id, runId))
			.get()?.experimentId;
		if (!id || find(this.db, id).testSet !== testSet) return undefined;
		const { active, msLeft } = experimentBudget(this.db, id);
		return active && msLeft > 0 ? id : undefined;
	}

	list(projectId?: string) {
		return this.db
			.select()
			.from(anvilExperiments)
			.where(projectId ? eq(anvilExperiments.projectId, projectId) : undefined)
			.orderBy(desc(anvilExperiments.createdAt))
			.limit(100)
			.all();
	}

	/** The experiment that an agent works on: the one that its workspace started. */
	activeIn(workspaceId: string) {
		const active = this.db
			.select({ id: anvilExperiments.id })
			.from(anvilExperiments)
			.where(
				and(
					eq(anvilExperiments.workspaceId, workspaceId),
					eq(anvilExperiments.status, "active"),
				),
			)
			.limit(2)
			.all();
		return active.length === 1 ? active[0]?.id : undefined;
	}

	async get(id: string) {
		const experiment = find(this.db, id);
		const rows = this.db
			.select()
			.from(anvilTrainingRuns)
			.where(eq(anvilTrainingRuns.experimentId, id))
			.orderBy(asc(anvilTrainingRuns.createdAt))
			.all();
		const runs = creditScores(
			await Promise.all(
				rows.map(async (row) => ({
					row,
					metrics: await experimentMetrics(this.outputRoot, row),
					evaluationId: null,
				})),
			),
			experiment,
		);
		return {
			...experiment,
			budget: experimentBudget(this.db, id),
			results: experimentResults(
				runs.map(({ row, metrics }) => ({
					id: row.id,
					spec: row.spec,
					code: row.provenance?.code ?? row.provenance?.tree ?? null,
					data: row.provenance?.data ?? null,
					status: row.status,
					metrics,
				})),
				experiment,
			),
			runs: runs.map(({ row, metrics, evaluationId }) => ({
				id: row.id,
				name: row.spec.name,
				seed: row.spec.seed ?? null,
				status: row.status,
				stopReason: row.stopReason,
				value: metrics?.[experiment.metric] ?? null,
				evaluationId,
				hypothesis: row.hypothesis,
				conclusion: row.conclusion,
				parentRunId: row.parentRunId,
			})),
		};
	}

	/** One page about the experiment, in Markdown. Each number links to its run. */
	async report(id: string, { stalledAt }: { stalledAt: number | null }) {
		const experiment = await this.get(id);
		const shown = new Set(experiment.runs.map((run) => run.id));
		const rows = new Map(
			this.db
				.select({
					id: anvilTrainingRuns.id,
					activeMs: anvilTrainingRuns.activeMs,
					usdPerHour: anvilTrainingRuns.usdPerHour,
				})
				.from(anvilTrainingRuns)
				.where(eq(anvilTrainingRuns.experimentId, id))
				.all()
				.map((row) => [row.id, row]),
		);
		return experimentReport({
			...experiment,
			stalledAt,
			evaluations: [...rows.values()].filter((row) => !shown.has(row.id)),
			runs: experiment.runs.map((run) => ({
				...run,
				activeMs: rows.get(run.id)?.activeMs ?? 0,
				usdPerHour: rows.get(run.id)?.usdPerHour ?? null,
			})),
		});
	}

	/** Sets the setup that others must beat. Any of its runs identifies it. */
	setBaseline(id: string, runId: string) {
		if (find(this.db, id).status !== "active")
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"The experiment has ended.",
			);
		const run = this.db
			.select({
				id: anvilTrainingRuns.id,
				configuration: anvilTrainingRuns.configuration,
			})
			.from(anvilTrainingRuns)
			.where(
				and(
					eq(anvilTrainingRuns.id, runId),
					eq(anvilTrainingRuns.experimentId, id),
				),
			)
			.get();
		if (!run)
			throw new TrainingError(
				"NOT_FOUND",
				"This run is not in the experiment.",
			);
		this.db
			.update(anvilExperiments)
			// The score of an evaluation belongs to the run that it scored.
			.set({ baselineRunId: run.configuration?.scoredRunId ?? runId })
			.where(eq(anvilExperiments.id, id))
			.run();
		return this.get(id);
	}

	/** The recorded results decide `achieved`, not the caller. */
	async finish(id: string, conclusion: string, by?: string) {
		const { status, results } = await this.get(id);
		if (status !== "active")
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"The experiment has ended.",
			);
		this.close(id, results.targetMet ? "achieved" : "finished", {
			conclusion,
			by,
		});
		return this.get(id);
	}

	stop(id: string, by?: string) {
		if (find(this.db, id).status === "active")
			this.close(id, "stopped", { by });
		return find(this.db, id);
	}

	stopProject(projectId: string) {
		const active = this.db
			.select({ id: anvilExperiments.id })
			.from(anvilExperiments)
			.where(
				and(
					eq(anvilExperiments.projectId, projectId),
					eq(anvilExperiments.status, "active"),
				),
			)
			.all();
		for (const { id } of active) this.close(id, "stopped");
	}

	private close(
		id: string,
		status: "achieved" | "finished" | "stopped",
		{ conclusion, by }: { conclusion?: string; by?: string } = {},
	) {
		this.db
			.update(anvilExperiments)
			.set({ status, conclusion, finishedAt: Date.now() })
			.where(eq(anvilExperiments.id, id))
			.run();
		const unfinished = this.db
			.select({ id: anvilTrainingRuns.id })
			.from(anvilTrainingRuns)
			.where(
				and(
					eq(anvilTrainingRuns.experimentId, id),
					inArray(anvilTrainingRuns.status, cancelableRunStatuses),
				),
			)
			.all();
		for (const run of unfinished) this.cancelRun(run.id, by);
	}
}
