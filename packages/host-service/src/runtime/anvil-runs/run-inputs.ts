import { readMachine } from "./machine";
import { fingerprintData, readCode, readEnvironment } from "./reproducibility";
import type { RunContext } from "./run-context";
import type { StoredRun } from "./run-store";

const QUEUE_WAIT_MS = 1000;

/** Records what a run trains with: its packages, data, code and machine. */
export class RunInputs {
	private readonly recording = new Map<string, Promise<void>>();
	private stopped = false;

	constructor(private readonly context: RunContext) {}

	stop() {
		this.stopped = true;
	}

	/** Waits for the record of a run that just started. */
	async recorded(id: string) {
		await this.recording.get(id);
	}

	record(run: StoredRun, cwd: string) {
		const recorded = this.read(run, cwd)
			.catch((error) =>
				console.warn("[anvil-runs] could not record the run inputs:", error),
			)
			.finally(() => this.recording.delete(run.id));
		this.recording.set(run.id, recorded);
	}

	private async read(run: StoredRun, cwd: string) {
		if (!run.provenance) return;
		const { store } = this.context;
		const { exact, tree, code: launched } = run.provenance;
		// Another machine gets the code from the launch and reports its own Python.
		const isLocal = !run.place;
		// Code can change while the run waits. Record the code that the run used.
		const waited = Date.now() - run.createdAt > QUEUE_WAIT_MS;
		const [environment, data, code, machine] = await Promise.all([
			isLocal ? readEnvironment(run.spec.command, cwd) : undefined,
			// The script of an exact local run reads the saved copy.
			fingerprintData(
				run.spec.data ?? [],
				exact && isLocal ? store.path(run.id, "source") : cwd,
			),
			waited && !exact && isLocal ? readCode(cwd, run.spec.args, run.id) : null,
			isLocal ? readMachine() : undefined,
		]);
		if (this.stopped) return;
		store.update(run.id, {
			provenance: {
				...(store.find(run.id)?.provenance ?? run.provenance),
				...(code && {
					...code,
					changedSinceLaunch: launched
						? code.code !== launched
						: code.tree !== tree,
				}),
				...(environment !== undefined && { environment }),
				...(machine && { machine }),
				data,
			},
		});
	}
}
