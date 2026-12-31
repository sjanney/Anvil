import type { RunSpec } from "@anvil/core";
import type { RunTarget } from "./project-folders";
import { diffSnapshots, readCode } from "./reproducibility";
import { createRunBranch } from "./run-branch";
import type { RunContext } from "./run-context";
import type { RunOutputs } from "./run-outputs";
import type { Run } from "./run-store";
import { listSavedFiles, previewSavedFiles } from "./saved-files";
import { TrainingError } from "./training-error";

const refuse = (message: string) =>
	new TrainingError("PRECONDITION_FAILED", message);

function requireSnapshot(run: Run) {
	const snapshot = run.provenance?.snapshot;
	if (!snapshot) throw refuse("Anvil has no saved code for this run.");
	return snapshot;
}

/** The code that Anvil saves with each run. */
export class RunCode {
	constructor(
		private readonly context: RunContext,
		private readonly outputs: RunOutputs,
	) {}

	/** The files that a run would save now. Null if Anvil would save no code. */
	filesToSave(target: RunTarget) {
		const cwd = this.context.folders.find(target);
		return cwd ? previewSavedFiles(cwd) : null;
	}

	/** Saves the code as it is now, and says what it is. */
	async save(target: RunTarget, spec: RunSpec, runId: string) {
		const cwd = this.context.folders.find(target);
		return {
			workspaceId: target.workspaceId ?? null,
			...(cwd
				? await readCode(cwd, spec.args, runId)
				: {
						commit: null,
						dirty: null,
						tree: null,
						code: null,
						snapshot: null,
					}),
		};
	}

	/** The files that a run saved although they are not in its commit. */
	savedFiles(id: string) {
		const { store, folders } = this.context;
		const run = store.require(id);
		const snapshot = requireSnapshot(run);
		return listSavedFiles(folders.checkout(run).cwd, snapshot).catch(() => {
			throw refuse("The saved code of this run is not in this repository.");
		});
	}

	/** What changed in the code from the run `from` to the run `id`, and what `from` ran with. */
	async diff(id: string, from: string) {
		const { store, folders } = this.context;
		const run = store.require(id);
		const baseline = store.require(from);
		if (baseline.projectId !== run.projectId)
			throw refuse("Choose two runs of the same project.");
		const before = baseline.provenance?.snapshot;
		const after = run.provenance?.snapshot;
		if (!before || !after)
			throw refuse("Anvil has no saved code for one of these runs.");
		const patch = await diffSnapshots(
			folders.checkout(run).cwd,
			before,
			after,
		).catch(() => {
			throw refuse(
				"The saved code of one of these runs is not in this repository.",
			);
		});
		return { patch, baseline: baseline.provenance };
	}

	/** Makes a branch with the code of a run, and says in its commit what the run showed. */
	async createBranch(id: string) {
		const { store, folders } = this.context;
		const run = store.require(id);
		const snapshot = requireSnapshot(run);
		// A branch with only the shared code would delete the project's own files.
		if (run.provenance?.shared)
			throw refuse(
				"The code of this run came from a shared result, not from this project.",
			);
		const { metrics } = await this.outputs.artifacts(id);
		const results = Object.entries(metrics ?? {}).map(
			([name, value]) => `- ${name}: ${value}`,
		);
		return createRunBranch(folders.checkout(run).cwd, {
			id,
			name: run.spec.name,
			args: run.spec.args,
			snapshot,
			notes: [
				...(run.hypothesis ? [`Hypothesis: ${run.hypothesis}`] : []),
				...(run.conclusion ? [`Conclusion: ${run.conclusion}`] : []),
				...(results.length > 0 ? [`Results:\n${results.join("\n")}`] : []),
			],
		}).catch((error) => {
			throw refuse(
				/reference already exists/.test(String(error))
					? "This run already has a branch."
					: "Git could not make the branch. The saved code may not be in this repository.",
			);
		});
	}
}
