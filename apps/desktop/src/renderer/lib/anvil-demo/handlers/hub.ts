import { DEMO_ANSWERS, DEMO_MODELS } from "../fixtures";
import type { DemoData } from "../store";
import type { RunHandlers } from "./handler";

const DATASETS = [
	{ id: "roneneldan/TinyStories", downloads: 42000, likes: 940 },
	{ id: "anvil-examples/support-qa", downloads: 3900, likes: 84 },
].map((dataset) => ({ ...dataset, task: null, gated: false }));

const find = (id: string) => DEMO_MODELS.find((model) => model.id === id);

const listDownloads = (downloads: DemoData["downloads"]) =>
	downloads.map((id) => {
		const model = find(id);
		return {
			id,
			status: "downloaded",
			sizeBytes: (model?.parameters ?? 0) * 2,
			textGeneration: model?.task !== "feature-extraction",
		};
	});

export const hubHandlers: RunHandlers = {
	models: ({ query = "", task, author, maxParameters, sort }) => {
		const sorted = DEMO_MODELS.filter(
			(model) =>
				model.id.toLowerCase().includes(query.toLowerCase()) &&
				(!task || task === model.task) &&
				(!author || model.id.startsWith(`${author}/`)) &&
				model.parameters <= (maxParameters ?? Number.POSITIVE_INFINITY),
		);
		return sort === "downloads" || sort === "likes"
			? sorted.toSorted((a, b) => b[sort] - a[sort])
			: sorted;
	},
	model: ({ id }) => {
		const model = find(id);
		if (!model) throw new Error("Hugging Face has no such model.");
		return model;
	},
	modelSize: ({ id }) => ({ bytes: (find(id)?.parameters ?? 0) * 2 }),
	datasets: ({ query = "" }) =>
		DATASETS.filter(({ id }) => id.toLowerCase().includes(query.toLowerCase())),
	datasetPreview: () => ({
		config: "default",
		split: "train",
		columns: ["prompt", "completion"],
		rows: DEMO_ANSWERS.map(({ prompt, expected }) => [prompt, expected]),
		format: "pairs",
		totalRows: 2400,
	}),
	datasetCheck: () => ({
		state: "checked",
		rows: 1200,
		usable: 1200,
		limited: false,
		problems: [],
		labels: [],
	}),
	modelDownloads: (_, { demo }) => listDownloads(demo.downloads),
	cancelModelDownload: (_, { demo }) => listDownloads(demo.downloads),
	downloadModel: ({ id }, { demo, update }) => {
		const downloads = [...new Set([...demo.downloads, id])];
		update((state) => ({ ...state, downloads }));
		return listDownloads(downloads);
	},
	removeModel: ({ id }, { demo, update }) => {
		const downloads = demo.downloads.filter((entry) => entry !== id);
		update((state) => ({ ...state, downloads }));
		return listDownloads(downloads);
	},
};
