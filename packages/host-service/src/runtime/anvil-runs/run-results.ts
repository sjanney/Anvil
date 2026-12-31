import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isUnfinishedRun } from "@anvil/core";
import { and, desc, eq, ne } from "drizzle-orm";
import { anvilTrainingRuns } from "../../db";
import type { AnvilExperiments } from "./experiments";
import { findDifferences, fingerprintData } from "./reproducibility";
import {
	collectResult,
	RESULT_FOLDER,
	type ResultPlan,
	writeResult,
} from "./result-export";
import {
	HUB_NAME,
	hubHeader,
	modelFiles,
	type ResultUploads,
	withoutLocalPaths,
} from "./result-upload";
import type { RunContext } from "./run-context";
import type { RunOutputs } from "./run-outputs";
import type { Run } from "./run-store";
import { shareableText } from "./share-safe";
import {
	localSpec,
	readSharedResult,
	type SharedRecord,
	shownCode,
} from "./shared-result";
import { TrainingError } from "./training-error";

const isPath = (path: string | undefined): path is string => !!path;

/** What leaves this machine about a run or an experiment, and what comes from others. */
export class RunResults {
	constructor(
		private readonly context: RunContext,
		private readonly outputs: RunOutputs,
		private readonly experiments: AnvilExperiments,
		private readonly uploads: ResultUploads,
	) {}

	/**
	 * The report of an experiment, without paths of this machine. With `write`,
	 * also saved as report.md in Anvil's folder for the experiment.
	 */
	async experimentReport(
		id: string,
		{ stalledAt = null, write }: { stalledAt?: number | null; write: boolean },
	) {
		const { folders, outputRoot } = this.context;
		const { projectId, workspaceId } = await this.experiments.get(id);
		const paths = [
			workspaceId ? folders.workspace(projectId, workspaceId) : undefined,
			folders.project(projectId),
		].filter(isPath);
		const markdown = shareableText(
			await this.experiments.report(id, { stalledAt }),
			paths,
		);
		const path = join(outputRoot, "experiments", id, "report.md");
		if (write) {
			await mkdir(dirname(path), { recursive: true });
			await writeFile(path, markdown);
		}
		return { markdown, path: write ? path : null };
	}

	/** The files of a folder that shows how a run was made. Without `write`, only their names. */
	async export(
		id: string,
		{ write }: { write: boolean },
	): Promise<ResultPlan & { path: string }> {
		const { store, folders } = this.context;
		const run = store.require(id);
		if (isUnfinishedRun(run.status))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Wait for the run to end before you export it.",
			);
		// Its arguments hold the test rows.
		if (run.configuration?.recipe === "evaluation")
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Export the run that trained the model, not its evaluation.",
			);
		const { samples, dataReport } = await this.outputs.progress(id);
		const { metrics } = await this.outputs.artifacts(id);
		const snapshot = run.provenance?.snapshot;
		const checkout = snapshot ? folders.checkout(run).cwd : undefined;
		const { contents, plan } = await collectResult(
			{
				...run,
				samples,
				dataReport,
				metrics,
				others: await this.related(run),
			},
			snapshot && checkout ? { cwd: checkout, snapshot } : null,
			[checkout, folders.project(run.projectId)].filter(isPath),
		);
		const path = store.path(id, RESULT_FOLDER);
		if (write) await writeResult(path, contents);
		return { ...plan, path };
	}

	/** The finished runs to judge a run against: other seeds, and its experiment. */
	private async related(run: Run) {
		const setup = (other: Pick<Run, "spec" | "provenance">) =>
			JSON.stringify([
				other.spec.command,
				other.spec.args,
				other.provenance?.code,
			]);
		const others = this.context.db
			.select()
			.from(anvilTrainingRuns)
			.where(
				and(
					eq(anvilTrainingRuns.projectId, run.projectId),
					eq(anvilTrainingRuns.status, "succeeded"),
					ne(anvilTrainingRuns.id, run.id),
				),
			)
			.orderBy(desc(anvilTrainingRuns.createdAt))
			.limit(1000)
			.all()
			.filter(
				(other) =>
					other.configuration?.recipe !== "evaluation" &&
					((run.experimentId && other.experimentId === run.experimentId) ||
						setup(other) === setup(run)),
			)
			.slice(0, 50);
		return Promise.all(
			others.map(async ({ id, spec }) => ({
				name: spec.name,
				seed: spec.seed ?? null,
				metrics: (await this.outputs.artifacts(id)).metrics,
			})),
		);
	}

	/** What an upload of the run would send, and to which account. Sends nothing. */
	async uploadPlan(id: string) {
		const [{ files, leftOut }, account, { checkpoints }] = await Promise.all([
			this.export(id, { write: false }),
			this.uploads.account(this.context.settings.python()),
			this.outputs.progress(id),
		]);
		const folder = this.context.store.path(id);
		const models = await Promise.all(
			checkpoints.map(async ({ name, format }) => ({
				name,
				files: (await modelFiles(folder, name, format)).map(
					({ path, bytes }) => ({ path, bytes }),
				),
			})),
		);
		return {
			account,
			files,
			leftOut,
			checkpoints: models.filter((model) => model.files.length > 0),
		};
	}

	/** Sends the result to a private repository. Ends before the upload does. */
	async upload(
		id: string,
		{
			account,
			name,
			checkpoint,
		}: { account: string; name: string; checkpoint?: string },
	) {
		if (!HUB_NAME.test(name))
			throw new TrainingError(
				"PRECONDITION_FAILED",
				"Use letters, numbers, dots, hyphens and underscores in the name.",
			);
		const { store, folders, outputRoot } = this.context;
		const run = store.require(id);
		const assertIdle = () => {
			if (this.uploads.isActive(id))
				throw new TrainingError("CONFLICT", "This run is already uploading.");
		};
		// The files of an upload must not change under it.
		assertIdle();
		const { checkpoints, dataReport } = await this.outputs.progress(id);
		const saved = checkpoints.find((entry) => entry.name === checkpoint);
		if (checkpoint && !saved)
			throw new TrainingError("NOT_FOUND", "The checkpoint does not exist.");
		const { path: folder, files } = await this.export(id, { write: true });
		const model = saved
			? await modelFiles(store.path(id), saved.name, saved.format)
			: [];
		assertIdle();
		// Beside the exported folder, which stays as it is.
		const scratch = store.path(id, "anvil-upload");
		await rm(scratch, { recursive: true, force: true });
		await mkdir(scratch, { recursive: true });
		const card = join(scratch, "README.md");
		await writeFile(
			card,
			hubHeader(dataReport, model) +
				(await readFile(join(folder, "README.md"), "utf8")),
		);
		assertIdle();
		this.uploads.start(id, this.context.settings.python(), { account, name }, [
			{ path: "README.md", source: card },
			...files
				.filter(({ path }) => path !== "README.md")
				.map(({ path }) => ({ path, source: join(folder, path) })),
			...(await withoutLocalPaths(
				model,
				scratch,
				[folders.project(run.projectId), outputRoot].filter(isPath),
			)),
		]);
	}

	/** What a shared folder holds, and what this computer needs to run it. Runs nothing. */
	async openShared(folder: string, projectId: string) {
		const { record, files, ignored, digest } = await readSharedResult(folder);
		const { cwd, spec, found, missing, hasRemovedKey } = await this.localShared(
			record,
			projectId,
		);
		const [{ packages }, data] = await Promise.all([
			findDifferences(spec, { environment: record.environment }, cwd),
			fingerprintData([...found.values()], cwd),
		]);
		const changedData = [...found.keys()].filter((name, index) => {
			const was = record.data.find(({ path }) => path === name);
			const now = data[index];
			// Other fingerprints hold times, which differ on every computer.
			return (
				was?.kind === "content" &&
				now?.kind === "content" &&
				was.hash !== now.hash
			);
		});
		return {
			name: record.name,
			digest,
			recordedStatus: record.status,
			metrics: record.metrics,
			gpus: record.gpus,
			system: record.environment?.platform ?? null,
			files: shownCode(files),
			ignored,
			command: spec.command,
			args: spec.args,
			localGpus: spec.gpuCount ?? 0,
			missing,
			hasRemovedKey,
			changedData,
			/** Null when Anvil does not know the packages of one side. */
			packages,
		};
	}

	/** The spec of a shared result on this computer. */
	async localShared(record: SharedRecord, projectId: string) {
		const cwd = this.context.folders.requireProject(projectId);
		const gpus = record.gpus
			? await this.context.discoverGpus().catch(() => [])
			: [];
		return {
			cwd,
			...localSpec(record, {
				projectPath: cwd,
				python: this.context.settings.python(),
				gpus: gpus.length,
			}),
		};
	}
}
