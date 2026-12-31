const DATASET_FILE = /\.(jsonl?|csv|parquet)$/i;

/** A path in the project. Anything else names a dataset on Hugging Face. */
export function isDatasetFile(dataset: string) {
	return DATASET_FILE.test(dataset);
}

const shortName = (id: string) =>
	id.trim().split("/").at(-1)?.replace(DATASET_FILE, "") ?? "";

export function suggestRunName(model: string, dataset: string) {
	return [shortName(model), shortName(dataset)].filter(Boolean).join(" · ");
}
