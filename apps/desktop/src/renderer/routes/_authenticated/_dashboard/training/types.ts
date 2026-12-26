import type {
	RunCheckpoint,
	RunConfiguration,
	RunMetricSample,
	RunPlace,
	RunProvenance,
	RunSpec,
	RunStarter,
	RunStatus,
	RunStopReason,
} from "@anvil/core";

/** Absent from a host older than remote training. */
interface RemoteFields {
	/** The ID of the machine at its provider. */
	remoteId?: string | null;
	/** Null or absent for a run on this machine. */
	place?: RunPlace | null;
	startedBy?: RunStarter | null;
	usdPerHour?: number | null;
	billedUsd?: number | null;
	/** Set while a remote run does not answer. It may still train. */
	contactLostAt?: number | null;
}

/** How a person finds the run again. */
interface LabelFields {
	tags?: string[] | null;
	pinnedAt?: number | null;
	archivedAt?: number | null;
	/** The disk space. Only a list that is sorted by it has this. */
	bytes?: number;
}

export interface RunDataReport {
	used: number;
	held_out: number;
	/** The number of rows left out, for each reason. */
	skipped: Record<string, number>;
	model?: { id: string; revision: string | null };
	dataset?: { id: string; revision: string | null };
}

export interface RunRecord extends RemoteFields, LabelFields {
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
	progress?: {
		samples: RunMetricSample[];
		checkpoints: RunCheckpoint[];
		/** Set by the built-in recipe. Absent from a host older than this field. */
		dataReport?: RunDataReport | null;
	};
	logTail: string;
	logTruncated: boolean;
	artifacts: {
		path: string;
		metrics: Record<string, number> | null;
		checkpoints: string[];
	};
}

export interface TrainingRunRow extends RemoteFields, LabelFields {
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

export type TrainingRunsFilter =
	| "all"
	| "active"
	| "finished"
	| "failed"
	| "archived";
