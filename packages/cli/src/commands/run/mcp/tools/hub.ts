import { z } from "zod";
import { resolveRunTarget } from "../../target";
import { structured } from "../structured";
import { project, type RegisterTools, reads } from "../tool-input";

const search = {
	query: z.string().trim().max(120).describe("Words to search for"),
};

/** Tools that find and check models and datasets. */
export const registerHubTools: RegisterTools = (server, host) => {
	server.registerTool(
		"models_search",
		{
			description: "Search the public Hugging Face model catalog.",
			inputSchema: search,
			annotations: { ...reads, openWorldHint: true },
		},
		async ({ query }) =>
			structured({ models: await host().anvilRuns.models.query({ query }) }),
	);
	server.registerTool(
		"datasets_search",
		{
			description: "Search the public Hugging Face dataset catalog.",
			inputSchema: search,
			annotations: { ...reads, openWorldHint: true },
		},
		async ({ query }) =>
			structured({
				datasets: await host().anvilRuns.datasets.query({ query }),
			}),
	);
	server.registerTool(
		"dataset_preview",
		{
			description:
				"Read the columns, the size and the first rows of a Hugging Face dataset. Its format is null when run_fine_tune cannot read the dataset as it is.",
			inputSchema: { id: z.string().describe("Dataset ID") },
			annotations: { ...reads, openWorldHint: true },
		},
		async ({ id }) =>
			structured({
				dataset: await host().anvilRuns.datasetPreview.query({ id }),
			}),
	);
	server.registerTool(
		"dataset_check",
		{
			description:
				"Check a dataset before you train on it. It reads the rows with the code of run_fine_tune, and reports how many rows can train, copies, broken or empty rows, long rows, email addresses, API keys, card numbers and labels. It gives row numbers, not the private text. Of a Hugging Face dataset it reads the first 10,000 rows.",
			inputSchema: {
				dataset: z
					.string()
					.describe(
						"A JSONL, JSON, CSV or Parquet file, relative to the project, or a Hugging Face dataset ID",
					),
				project,
			},
			annotations: { ...reads, openWorldHint: true },
		},
		async ({ dataset, project }) => {
			const client = host();
			return structured({
				check: await client.anvilRuns.datasetCheck.query({
					...(await resolveRunTarget(client, project)),
					dataset,
				}),
			});
		},
	);
};
