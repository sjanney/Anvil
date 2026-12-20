import type { RunSpec, RunStatus } from "@anvil/core";

export interface RunRecord {
	id: string;
	projectId: string;
	spec: RunSpec;
	status: RunStatus;
	createdAt: number;
	startedAt: number | null;
	finishedAt: number | null;
	exitCode: number | null;
	logTail: string;
	logTruncated: boolean;
	artifacts: {
		path: string;
		metrics: Record<string, number> | null;
		checkpoints: string[];
	};
}
