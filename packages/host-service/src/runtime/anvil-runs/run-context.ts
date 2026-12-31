import { statfsSync } from "node:fs";
import { dirname } from "node:path";
import type { HostDb } from "../../db";
import { discoverGpus, type GpuDevice } from "./gpu";
import { ProjectFolders } from "./project-folders";
import { type RunLog, RunStore } from "./run-store";
import { TrainingSettings } from "./training-settings";

/** What every part of the training runtime reads. `AnvilRuns` makes one. */
export interface RunContext {
	db: HostDb;
	outputRoot: string;
	store: RunStore;
	folders: ProjectFolders;
	settings: TrainingSettings;
	discoverGpus: () => Promise<GpuDevice[]>;
	/** Null when this machine does not say. */
	freeDiskBytes: () => number | null;
}

export function createRunContext(
	db: HostDb,
	outputRoot: string,
	{
		freeDiskBytes = readFreeDiskBytes,
		discoverGpus: findGpus = discoverGpus,
		liveLog,
	}: {
		freeDiskBytes?: (path: string) => number | null;
		discoverGpus?: typeof discoverGpus;
		liveLog: (id: string) => RunLog | undefined;
	},
): RunContext {
	return {
		db,
		outputRoot,
		store: new RunStore(db, outputRoot, liveLog),
		folders: new ProjectFolders(db),
		settings: new TrainingSettings(db),
		discoverGpus: findGpus,
		freeDiskBytes: () => freeDiskBytes(dirname(outputRoot)),
	};
}

function readFreeDiskBytes(path: string) {
	try {
		const { bavail, bsize } = statfsSync(path);
		return bavail * bsize;
	} catch {
		return null;
	}
}
