import { isDatasetFile } from "@anvil/core";
import type { TrainingRunRow } from "../../../types";
import { runArguments } from "../../../utils/runArguments";

type DatasetRun = Pick<TrainingRunRow, "configuration" | "spec">;

export const runDataset = ({ configuration, spec }: DatasetRun) =>
	configuration?.dataset ?? runArguments(spec.args).get("--dataset") ?? null;

/** Each dataset that a run used, the latest first. */
export const runDatasets = (runs: readonly DatasetRun[]) => [
	...new Set(runs.flatMap((run) => runDataset(run) ?? [])),
];

/** Runs also name files and data that scripts make, which Hugging Face does not have. */
export const isHubDataset = (id: string) =>
	/^[\w.-]+\/[\w.-]+$/.test(id) && !isDatasetFile(id);
