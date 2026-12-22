const shortName = (id: string) =>
	id
		.trim()
		.split("/")
		.at(-1)
		?.replace(/\.(jsonl?|csv|parquet)$/i, "") ?? "";

export function suggestRunName(model: string, dataset: string) {
	return [shortName(model), shortName(dataset)].filter(Boolean).join(" · ");
}
