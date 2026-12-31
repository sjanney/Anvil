import { randomUUID } from "node:crypto";
import { rm } from "node:fs/promises";
import {
	isPaidPlace,
	type RunConfiguration,
	type RunPlace,
	type RunProvenance,
	type RunSpec,
	type RunStarter,
} from "@anvil/core";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { remotePlace } from "../anvil-places/places";
import { assertNoTwin, experimentBudget } from "./experiments";
import type { RunTarget } from "./project-folders";
import {
	deleteSnapshot,
	extractSnapshot,
	findDifferences,
	fingerprintData,
	shareSnapshot,
} from "./reproducibility";
import type { RunCheckpoints } from "./run-checkpoints";
import type { RunChecks } from "./run-checks";
import type { RunCode } from "./run-code";
import type { RunContext } from "./run-context";
import type { RunInputs } from "./run-inputs";
import type { RunResults } from "./run-results";
import type { Run } from "./run-store";
import {
	readSharedResult,
	type SharedRecord,
	saveSharedCode,
} from "./shared-result";
import { TrainingError } from "./training-error";

const refuse = (message: string) =>
	new TrainingError("PRECONDITION_FAILED", message);

export interface RunLinks {
	parentRunId?: string;
	experimentId?: string;
	hypothesis?: string;
	/** The agent to wake when the run ends. */
	notify?: TerminalAgentBinding;
	/** Where the run trains. Without it, on this machine. */
	place?: RunPlace;
	startedBy?: RunStarter;
}

export interface RunOptions extends RunLinks {
	configuration?: RunConfiguration;
	provenance?: RunProvenance;
	/** The price that the host looked up for a paid place. */
	usdPerHour?: number;
}

export interface LauncherOptions {
	checks: RunChecks;
	checkpoints: RunCheckpoints;
	code: RunCode;
	inputs: RunInputs;
	results: RunResults;
	/** Waits until the checkpoints of a run are complete after a restart. */
	settled: (id: string) => Promise<void>;
	/** Starts the run now, if there is room. */
	onQueued: () => void;
}

/** Every way to put a new run in the queue. */
export class RunLauncher {
	constructor(
		private readonly context: RunContext,
		private readonly options: LauncherOptions,
	) {}

	enqueue(
		projectId: string,
		spec: RunSpec,
		id: string = randomUUID(),
		// A notice is the first line of the log of the run.
		{ notice, ...options }: RunOptions & { notice?: string | null } = {},
	) {
		const { store } = this.context;
		const { checks } = this.options;
		const known = store.find(id);
		if (known) return known;
		checks.accepts(projectId, options.experimentId, options);
		if (isPaidPlace(options.place)) checks.affordable(spec, options.usdPerHour);
		store.queue({
			id,
			projectId,
			spec,
			...options,
			...(notice && { logTail: notice }),
			place: remotePlace(options.place),
		});
		this.options.onQueued();
		return store.find(id);
	}

	async launch(
		target: RunTarget,
		spec: RunSpec,
		{ id = randomUUID(), ...options }: RunOptions & { id?: string } = {},
	) {
		const { db, store, folders } = this.context;
		const { checks, code } = this.options;
		const { projectId } = target;
		const { experimentId } = options;
		const known = store.find(id);
		if (known) return known;
		checks.accepts(projectId, experimentId, options);
		if (options.configuration?.recipe !== "evaluation")
			await checks.metricIsWritten(experimentId);
		await checks.canRun(spec, options);
		const notice = await checks.protectedData(target, spec);
		const provenance = await code.save(target, spec, id);
		checks.codeCanMove(options.place, provenance);
		const paid = await checks.price(spec, options);
		const cwd = folders.find(target);
		if (experimentId && options.notify && cwd) {
			const data = await fingerprintData(spec.data ?? [], cwd);
			// Nothing waits between this check and the new run.
			assertNoTwin(db, experimentId, {
				id,
				spec: paid.spec,
				provenance: { ...provenance, data },
				place: remotePlace(options.place),
			});
		}
		return this.enqueue(projectId, paid.spec, id, {
			...options,
			notice,
			usdPerHour: paid.usdPerHour,
			provenance,
		});
	}

	/** Runs the same spec again, with the live code or with the saved snapshot. */
	async rerun(
		id: string,
		{
			seed,
			name,
			exact = false,
			newId = randomUUID(),
			...links
		}: RunLinks & {
			seed?: number;
			name?: string;
			exact?: boolean;
			newId?: string;
		} = {},
	) {
		const { store, folders } = this.context;
		const { checks, inputs } = this.options;
		await inputs.recorded(id);
		const original = store.require(id);
		const { projectId, provenance: recorded } = original;
		const spec: RunSpec = {
			...original.spec,
			...(seed !== undefined && { seed }),
			...(name && { name }),
		};
		const { cwd, workspaceId } = folders.checkout(original);
		const options = this.inherit(original, links);
		const differences = await findDifferences(spec, recorded ?? {}, cwd);
		const started = store.find(newId);
		if (started) return { run: started, differences };
		checks.accepts(projectId, options.experimentId, options);
		await checks.metricIsWritten(options.experimentId);
		await checks.canRun(spec, options);
		// The code of a shared result is not in the project.
		if (!exact && !recorded?.shared) {
			const run = await this.launch({ projectId, workspaceId }, spec, {
				...options,
				id: newId,
			});
			return { run, differences };
		}
		const snapshot = recorded?.snapshot;
		if (!snapshot)
			throw refuse(
				"Anvil has no code snapshot for this run. Run it again with the current code.",
			);
		checks.codeCanMove(options.place, recorded);
		const run = await this.withSavedCode(cwd, snapshot, newId, async () => {
			await shareSnapshot(cwd, snapshot, newId);
			const paid = await checks.price(spec, options);
			return this.enqueue(projectId, paid.spec, newId, {
				...options,
				usdPerHour: paid.usdPerHour,
				provenance: {
					workspaceId: workspaceId ?? null,
					commit: recorded.commit,
					dirty: recorded.dirty,
					tree: recorded.tree,
					code: recorded.code,
					snapshot,
					exact: true,
					shared: recorded.shared,
				},
			});
		});
		// An exact run on this machine reads the data of the saved code.
		const data =
			recorded.data && !remotePlace(options.place)
				? (await fingerprintData(spec.data ?? [], store.path(newId, "source")))
						.filter(
							({ path, hash }) =>
								recorded.data?.find((item) => item.path === path)?.hash !==
								hash,
						)
						.map(({ path }) => path)
				: differences.data;
		return { run, differences: { ...differences, code: false, data } };
	}

	/** Starts a new run that continues from a checkpoint of an ended run. */
	async resume(
		id: string,
		{
			checkpoint,
			name,
			maxMinutes,
			newId,
			...links
		}: RunLinks & {
			checkpoint?: string;
			name?: string;
			maxMinutes?: number;
			newId?: string;
		} = {},
	) {
		const { store, folders } = this.context;
		const { checkpoints, settled } = this.options;
		const original = store.require(id);
		if (original.provenance?.shared)
			throw refuse(
				"Anvil cannot resume a run of a shared result. Run it again from the start.",
			);
		await settled(id);
		const chosen = checkpoint ?? (await checkpoints.newest(id))?.name;
		if (!chosen) throw refuse("This run did not save a checkpoint.");
		return this.launch(
			{
				projectId: original.projectId,
				workspaceId: folders.checkout(original).workspaceId,
			},
			{
				...original.spec,
				name: name ?? original.spec.name,
				resume: { runId: id, checkpoint: chosen },
				...(maxMinutes && {
					limits: { ...original.spec.limits, maxMinutes },
				}),
			},
			{ ...this.inherit(original, links), id: newId },
		);
	}

	/** Runs the shared code. `digest` proves that it is what the person saw. */
	async rerunShared(
		folder: string,
		projectId: string,
		digest: string,
		{ newId = randomUUID(), ...options }: RunLinks & { newId?: string } = {},
	) {
		const started = this.context.store.find(newId);
		if (started) return started;
		if (options.startedBy !== "user")
			throw refuse(
				"A shared result holds the code of another person. Only a person can start it: open it in the app, or use a terminal outside Anvil.",
			);
		const { checks, results } = this.options;
		const result = await readSharedResult(folder);
		const { record } = result;
		if (result.digest !== digest)
			throw new TrainingError(
				"CONFLICT",
				"The folder changed after you opened it. Open it again and read the code.",
			);
		const { cwd, spec, missing, hasRemovedKey } = await results.localShared(
			record,
			projectId,
		);
		if (missing.length > 0)
			throw refuse(
				`These files are not in the project: ${missing.join(", ")}. Put them there first.`,
			);
		if (hasRemovedKey)
			throw refuse(
				"The command had a key, which Anvil took out. Run it yourself with your own key.",
			);
		checks.accepts(projectId, options.experimentId);
		const { tree, snapshot } = await saveSharedCode(cwd, result.files, newId);
		return this.withSavedCode(cwd, snapshot, newId, () =>
			this.enqueue(projectId, spec, newId, {
				...options,
				configuration: {
					recipe: record.recipe ?? "project-script",
					model: sharedId(record.model),
					dataset: sharedId(record.dataset),
				},
				provenance: {
					workspaceId: null,
					commit: null,
					dirty: null,
					tree,
					code: tree,
					snapshot,
					exact: true,
					shared: {
						id: record.id,
						name: record.name,
						metrics: record.metrics,
						model: withRevision(record.model),
						dataset: withRevision(record.dataset),
					},
				},
			}),
		);
	}

	/** Puts the saved code in the folder of a new run, and removes it if none starts. */
	private async withSavedCode<T>(
		cwd: string,
		snapshot: string,
		newId: string,
		start: () => T | Promise<T>,
	) {
		const { store } = this.context;
		try {
			await extractSnapshot(cwd, snapshot, store.path(newId));
			return await start();
		} catch (error) {
			if (!store.find(newId)) {
				await rm(store.path(newId), { recursive: true, force: true });
				await deleteSnapshot(cwd, newId);
			}
			throw error;
		}
	}

	/** Repeats and resumed runs stay in the experiment while it is active. */
	private inherit(original: Run, links: RunLinks): RunOptions {
		const isInActive =
			original.experimentId &&
			experimentBudget(this.context.db, original.experimentId).active;
		return {
			...links,
			place: links.place ?? original.place ?? undefined,
			experimentId:
				links.experimentId ??
				(isInActive ? (original.experimentId ?? undefined) : undefined),
			parentRunId: original.id,
			configuration: original.configuration ?? undefined,
		};
	}
}

type SharedSource = SharedRecord["model"];

const withRevision = (source: SharedSource) =>
	typeof source === "object" && source ? source : undefined;

const sharedId = (source: SharedSource) =>
	(typeof source === "object" ? source?.id : source) ?? undefined;
