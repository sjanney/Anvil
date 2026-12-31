import { rm } from "node:fs/promises";
import { newestFirst, type RunSpec } from "@anvil/core";
import { eq, isNotNull } from "drizzle-orm";
import { anvilRunProposals, anvilTrainingRuns } from "../../db";
import {
	describeCheckpoint,
	isPartial,
	limitCheckpoints,
	pruneCheckpoints,
	readCheckpoints,
} from "./checkpoints";
import type { ModelSource } from "./local-model";
import type { RunContext } from "./run-context";
import { mentionsPath } from "./run-mentions";
import { readTinyTextCheckpoint } from "./tiny-text-checkpoint";
import { TrainingError } from "./training-error";

/** The checkpoints in the run folders. */
export class RunCheckpoints {
	constructor(private readonly context: RunContext) {}

	/** Every checkpoint of a run, the newest first. */
	list(id: string) {
		const { store } = this.context;
		return readCheckpoints(store.path(id), store.marks(id));
	}

	/** Saved checkpoints of every ended run that the playground and evals can open. */
	async open() {
		const runs = this.context.db
			.select({
				id: anvilTrainingRuns.id,
				projectId: anvilTrainingRuns.projectId,
				spec: anvilTrainingRuns.spec,
			})
			.from(anvilTrainingRuns)
			.where(isNotNull(anvilTrainingRuns.finishedAt))
			.all();
		const saved = [];
		for (const run of runs) {
			const checkpoints = await Promise.all(
				limitCheckpoints(await this.list(run.id)).map(describeCheckpoint),
			);
			const open = checkpoints.filter(({ format }) => format !== null);
			if (open.length === 0) continue;
			saved.push({
				newest: Math.max(...open.map(({ updatedAt }) => updatedAt)),
				checkpoints: open.map((checkpoint) => ({
					...checkpoint,
					runId: run.id,
					runName: run.spec.name,
					projectId: run.projectId,
				})),
			});
		}
		return saved
			.sort((a, b) => b.newest - a.newest)
			.flatMap(({ checkpoints }) => checkpoints);
	}

	async assertSaved(id: string, name: string) {
		if (!(await this.list(id)).some((entry) => entry.name === name))
			throw new TrainingError("NOT_FOUND", "The checkpoint does not exist.");
	}

	/** The one that a resumed run continues from, unless it names another. */
	async newest(id: string) {
		const saved = (await this.list(id)).filter(({ name }) => !isPartial(name));
		// A final model without a step has no training state to continue from.
		return saved.find(({ step }) => step !== null) ?? saved[0];
	}

	/** A person can ask Anvil to keep a checkpoint, so that it is never removed by age. */
	async keep(id: string, name: string, keep: boolean) {
		const { store } = this.context;
		store.require(id);
		await this.assertSaved(id, name);
		const kept = new Set(store.marks(id).kept);
		if (keep) kept.add(name);
		else kept.delete(name);
		store.update(id, { keptCheckpoints: [...kept] });
	}

	async remove(id: string, name: string) {
		await this.assertSaved(id, name);
		this.assertNotNeeded(id, name);
		await rm(this.context.store.path(id, "checkpoints", name), {
			recursive: true,
			force: true,
		});
	}

	/** Turns a run and one of its checkpoints into something that a script can open. */
	async modelSource({
		model,
		checkpointRunId,
		checkpoint = "bigram.json",
	}: {
		model?: string;
		checkpointRunId?: string;
		checkpoint?: string;
	}): Promise<ModelSource> {
		if (!checkpointRunId) {
			if (model) return { model };
			throw new TrainingError("PRECONDITION_FAILED", "Choose a model.");
		}
		const { store } = this.context;
		const run = store.require(checkpointRunId);
		const found = (await this.list(checkpointRunId)).find(
			({ name }) => name === checkpoint,
		);
		const saved = found && (await describeCheckpoint(found));
		const folder = store.path(checkpointRunId, "checkpoints", checkpoint);
		if (saved?.format === "tiny-text")
			return { tiny: await readTinyTextCheckpoint(store.path(run.id)) };
		if (saved?.format === "adapter" && saved.baseModel)
			return { model: saved.baseModel, adapter: folder };
		if (saved?.format === "model")
			return { model: folder, tokenizer: model ?? run.configuration?.model };
		throw new TrainingError(
			"PRECONDITION_FAILED",
			"Anvil cannot open this checkpoint. Save the model and its tokenizer with save_pretrained().",
		);
	}

	/** The waiting run or proposal that reads a checkpoint of the run `id`. */
	private dependent(id: string, checkpoint?: string) {
		const { db, store } = this.context;
		const mentions = mentionsPath(
			store.path(id, ...(checkpoint ? ["checkpoints", checkpoint] : [])),
		);
		const needs = ({ spec }: { spec: RunSpec }) =>
			(spec.resume?.runId === id &&
				(!checkpoint || spec.resume.checkpoint === checkpoint)) ||
			mentions(spec);
		const run = store
			.unfinished()
			.find((other) => other.id !== id && needs(other));
		if (run) return { kind: "run" as const, name: run.spec.name };
		const proposal = db
			.select({ spec: anvilRunProposals.spec })
			.from(anvilRunProposals)
			.where(eq(anvilRunProposals.status, "pending"))
			.all()
			.find(needs);
		return proposal && { kind: "proposal" as const, name: proposal.spec.name };
	}

	assertNotNeeded(id: string, checkpoint?: string) {
		const dependent = this.dependent(id, checkpoint);
		if (!dependent) return;
		const { kind, name } = dependent;
		throw new TrainingError(
			"PRECONDITION_FAILED",
			kind === "run"
				? `The run "${name}" needs a checkpoint of this run. Wait for it to end, or cancel it.`
				: `The proposal "${name}" needs a checkpoint of this run. Approve or decline it first.`,
		);
	}

	private prune(id: string, keepLast: number, onlyList = false) {
		const { store } = this.context;
		return pruneCheckpoints(store.path(id), {
			keepLast,
			marks: () => store.marks(id),
			isNeeded: (name) => Boolean(this.dependent(id, name)),
			onlyList,
		});
	}

	/** Removes the old checkpoints of a run that just ended, and says so for its log. */
	async pruneEnded(id: string, keepLast: number) {
		const { removed, unscored } = await this.prune(id, keepLast);
		if (unscored)
			return "[anvil] Kept every checkpoint: none has a validation score, so Anvil cannot tell which is best.\n";
		return removed.length > 0
			? `[anvil] Removed ${removed.length} old checkpoint(s), as set in Limits: ${newestFirst(
					removed.map((name) => ({ name, updatedAt: 0 })),
				)
					.map(({ name }) => name)
					.join(", ")}\n`
			: "";
	}

	/** Keeps the best and the last checkpoint of each ended run. With `onlyList`, counts the others. */
	async removeOld({ onlyList }: { onlyList: boolean }) {
		const total = { runs: 0, checkpoints: 0, bytes: 0 };
		// The script of an interrupted run can still be writing.
		for (const id of this.context.store.idsWith([
			"succeeded",
			"failed",
			"canceled",
		])) {
			const { removed, bytes } = await this.prune(id, 1, onlyList);
			if (removed.length === 0) continue;
			total.runs += 1;
			total.checkpoints += removed.length;
			total.bytes += bytes;
		}
		return total;
	}
}
