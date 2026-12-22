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
