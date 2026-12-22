import type { RunConfiguration, RunSpec, RunStatus } from "@anvil/core";

export interface TrainingRunRow {
	id: string;
	projectId: string;
	spec: RunSpec;
	status: RunStatus;
	createdAt: number;
	startedAt: number | null;
	finishedAt: number | null;
	exitCode: number | null;
	experimentId?: string | null;
	configuration?: RunConfiguration | null;
	/** Absent from a host older than this field. */
	metrics?: Record<string, number> | null;
}

export type TrainingRunsFilter = "all" | "active" | "finished" | "failed";
