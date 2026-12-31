import {
	isUnfinishedRun,
	type RunPlace,
	type RunProvenance,
	type RunSpec,
	recipeOf,
	runTimeLimit,
	wantsGpu,
} from "@anvil/core";
import {
	type AnvilPlaces,
	remotePlace,
	rentedGpus,
} from "../anvil-places/places";
import { assertExperimentAccepts, assertMetricIsWritten } from "./experiments";
import type { RunTarget } from "./project-folders";
import { checkProtectedRows } from "./protected-data";
import type { RunCheckpoints } from "./run-checkpoints";
import type { RunContext } from "./run-context";
import type { RunOptions } from "./run-launcher";
import { TrainingError } from "./training-error";

const refuse = (message: string) =>
	new TrainingError("PRECONDITION_FAILED", message);

/** What must be true before a run can wait in the queue. */
export class RunChecks {
	constructor(
		private readonly context: RunContext,
		private readonly checkpoints: RunCheckpoints,
		private readonly places: AnvilPlaces,
	) {}

	/** The queue has room, and the experiment takes another run. */
	accepts(
		projectId: string,
		experimentId: string | undefined,
		run: Pick<RunOptions, "configuration"> = {},
	) {
		const { db, settings, store } = this.context;
		const { maxQueuedRuns } = settings.limits();
		if (store.counts().queued >= maxQueuedRuns)
			throw new TrainingError(
				"TOO_MANY_REQUESTS",
				`The queue already holds ${maxQueuedRuns} runs, the limit on this host. Wait for a run to finish.`,
			);
		if (experimentId) assertExperimentAccepts(db, experimentId, projectId, run);
	}

	/** A proposal must pass this too, before a person sees it. */
	async metricIsWritten(experimentId: string | undefined) {
		const { db, outputRoot } = this.context;
		if (experimentId) await assertMetricIsWritten(db, outputRoot, experimentId);
	}

	/** The checkpoint to continue from exists, and the place can do the run. */
	async canRun(spec: RunSpec, options: RunOptions) {
		if (spec.resume) await this.canResume(spec.resume);
		await this.placeCanRun(spec, options);
	}

	private async canResume({
		runId,
		checkpoint,
	}: NonNullable<RunSpec["resume"]>) {
		if (isUnfinishedRun(this.context.store.require(runId).status))
			throw refuse("Wait for the run to end before you resume it.");
		await this.checkpoints.assertSaved(runId, checkpoint);
	}

	private async placeCanRun(
		spec: RunSpec,
		{ place, configuration, startedBy }: RunOptions,
	) {
		const remote = remotePlace(place);
		if (!remote) return this.hasGpus(spec);
		if (remote.kind === "provider") {
			// An approved proposal is the only way for an agent to spend money.
			if (startedBy !== "user")
				throw refuse(
					"This place costs money. Propose the run, so that a person can approve it.",
				);
			this.places.provider(remote.provider);
			return;
		}
		await this.places.machines.assertCanRun(
			remote.machineId,
			spec,
			recipeOf(configuration)?.needs === "training-packages",
		);
	}

	private async hasGpus(spec: RunSpec) {
		if (!wantsGpu(spec)) return;
		const gpus = await this.context.discoverGpus().catch(() => null);
		if (!gpus) return;
		const missing = spec.gpuIds.filter(
			(id) => !gpus.some(({ index }) => index === id),
		);
		if (missing.length === 0 && (spec.gpuCount ?? 0) <= gpus.length) return;
		const found =
			gpus.length === 0
				? "This machine has no NVIDIA GPU."
				: `This machine has ${gpus.length} NVIDIA GPU(s): ${gpus.map(({ index }) => index).join(", ")}.`;
		throw refuse(
			process.platform === "darwin"
				? `${found} Start the run without a GPU request: scripts can use the Apple GPU directly.`
				: `${found} Change the GPU request and start the run again.`,
		);
	}

	/** Refuses data that holds rows of a protected test set. May return a notice. */
	async protectedData(target: RunTarget, spec: RunSpec) {
		const cwd = this.context.folders.find(target);
		return cwd ? checkProtectedRows(cwd, spec.data) : null;
	}

	/** Another machine gets a copy of the saved code. */
	codeCanMove(
		place: RunPlace | undefined,
		{ snapshot }: Pick<RunProvenance, "snapshot">,
	) {
		if (remotePlace(place) && !snapshot)
			throw refuse(
				"Training on another machine copies the saved code. Anvil could not save it: the project must be a Git repository, with less than 100 MB of uncommitted files.",
			);
	}

	/**
	 * A paid run keeps the time limit that it had when its price was accepted.
	 * The host looks up the price, so nobody can bring their own.
	 */
	async price(spec: RunSpec, { place }: { place?: RunPlace }) {
		if (place?.kind !== "provider") return { spec, usdPerHour: undefined };
		const maxMinutes = runTimeLimit(spec, this.context.settings.limits());
		return {
			spec: { ...spec, limits: { ...spec.limits, maxMinutes } },
			usdPerHour: await this.places
				.provider(place.provider)
				.usdPerHour(place.gpuType, rentedGpus(spec)),
		};
	}

	affordable(spec: RunSpec, usdPerHour: number | undefined) {
		const maxMinutes = spec.limits?.maxMinutes;
		if (usdPerHour === undefined || !maxMinutes)
			throw refuse("A paid run needs a price and a time limit.");
		this.places.spending.assertFits(usdPerHour, maxMinutes);
	}
}
