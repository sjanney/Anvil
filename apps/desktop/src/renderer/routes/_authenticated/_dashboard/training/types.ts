import type {
	RunCheckpoint,
	RunConfiguration,
	RunMetricSample,
	RunProvenance,
	RunSpec,
	RunStatus,
	RunStopReason,
} from "@anvil/core";

export interface RunRecord {
	id: string;
	projectId: string;
	spec: RunSpec;
	status: RunStatus;
	createdAt: number;
	startedAt: number | null;
	finishedAt: number | null;
	exitCode: number | null;
	stopReason?: RunStopReason | null;
	experimentId?: string | null;
	/** What the person or agent expected this run to show. */
	hypothesis?: string | null;
	/** What it did show. */
	conclusion?: string | null;
	assignedGpuIds?: number[] | null;
	configuration?: RunConfiguration | null;
	provenance?: RunProvenance | null;
	progress?: { samples: RunMetricSample[]; checkpoints: RunCheckpoint[] };
	logTail: string;
	logTruncated: boolean;
	artifacts: {
		path: string;
		metrics: Record<string, number> | null;
		checkpoints: string[];
	};
}

export interface TrainingRunRow {
	id: string;
	projectId: string;
	spec: RunSpec;
	status: RunStatus;
	createdAt: number;
	startedAt: number | null;
	finishedAt: number | null;
	exitCode: number | null;
	stopReason?: RunStopReason | null;
	experimentId?: string | null;
	/** The GPUs that the run got. Empty on the CPU or an Apple chip. */
	assignedGpuIds?: number[] | null;
	configuration?: RunConfiguration | null;
	/** Absent from a host older than this field. */
	hasSavedCode?: boolean;
	/** Absent from a host older than this field. */
	metrics?: Record<string, number> | null;
}

export type TrainingRunsFilter = "all" | "active" | "finished" | "failed";
