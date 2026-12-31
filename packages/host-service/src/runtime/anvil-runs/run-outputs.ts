import {
	readAnswers,
	readRunArtifacts,
	readRunMetrics,
	readRunProgress,
} from "./artifacts";
import type { RunContext } from "./run-context";

/** What the script of a run wrote: metrics, samples and answers. */
export class RunOutputs {
	private readonly finished = new Map<string, Record<string, number>>();

	constructor(private readonly context: RunContext) {}

	async listWithMetrics(limit?: number, withPinned?: boolean) {
		return Promise.all(
			this.context.store.list(limit, withPinned).map(async (run) => ({
				...run,
				metrics: await this.metrics(run.id, run.finishedAt !== null),
			})),
		);
	}

	private async metrics(id: string, isFinished: boolean) {
		const known = this.finished.get(id);
		if (known) return known;
		const metrics = await readRunMetrics(this.context.store.path(id));
		if (isFinished && metrics) this.finished.set(id, metrics);
		return metrics;
	}

	forget(id: string) {
		this.finished.delete(id);
	}

	async artifacts(id: string) {
		const { store } = this.context;
		const path = store.path(id);
		return { path, ...(await readRunArtifacts(path, store.marks(id))) };
	}

	progress(id: string) {
		const { store } = this.context;
		return readRunProgress(store.path(id), store.marks(id));
	}

	answers(id: string) {
		const { store } = this.context;
		return readAnswers(store.path(store.require(id).id));
	}
}
