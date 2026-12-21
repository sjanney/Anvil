import type { RunSpec, RunStatus } from "@anvil/core";

export interface TrainingRunRow {
	id: string;
	projectId: string;
	spec: RunSpec;
	status: RunStatus;
	createdAt: number;
	startedAt: number | null;
	finishedAt: number | null;
	exitCode: number | null;
}

export type TrainingRunsFilter = "all" | "active" | "finished" | "failed";
