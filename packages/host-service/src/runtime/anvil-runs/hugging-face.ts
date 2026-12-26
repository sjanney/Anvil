import { type ChildProcess, execFile, spawn } from "node:child_process";
import { readdir, readFile, rm, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { datasetFormat } from "@anvil/core";
import { z } from "zod";

const HUB = "https://huggingface.co";
const MAX_DOWNLOAD_HISTORY = 100;

export const hubRepoId = z
	.string()
	.max(192)
	.regex(/^[\w][\w.-]*(?:\/[\w][\w.-]*)?$/);

export const hubSearchInput = z.object({
	query: z.string().trim().max(120),
	sort: z.enum(["downloads", "likes", "trendingScore"]).default("downloads"),
	task: z
		.enum([
			"text-generation",
			"image-text-to-text",
			"feature-extraction",
			"text-to-image",
		])
		.optional(),
	author: z
		.string()
		.max(96)
		.regex(/^[\w][\w.-]*$/)
		.optional(),
	maxParameters: z.number().int().positive().optional(),
});

const catalogEntry = z.object({
	id: hubRepoId,
	downloads: z.number().nonnegative().optional(),
	likes: z.number().nonnegative().optional(),
	pipeline_tag: z.string().optional(),
	gated: z.union([z.boolean(), z.string()]).optional(),
	safetensors: z
		.object({
			total: z.number().positive(),
			parameters: z.record(z.string(), z.number()).optional(),
			totalFileSize: z.number().positive().optional(),
		})
		.nullish()
		.catch(null),
	tags: z.array(z.string()).optional(),
});

type CatalogEntry = z.output<typeof catalogEntry>;

/** `total` can miss most of the weights, while the count for each number type is complete. */
function countParameters({ safetensors }: CatalogEntry) {
	if (!safetensors) return null;
	const counts = Object.values(safetensors.parameters ?? {});
	return Math.max(
		safetensors.total,
		counts.reduce((sum, count) => sum + count, 0),
	);
}

function toHubEntry(entry: CatalogEntry) {
	const { id, downloads, likes, pipeline_tag: task, gated, tags } = entry;
	return {
		id,
		downloads: downloads ?? 0,
		likes: likes ?? 0,
		task: task ?? null,
		gated: !!gated,
		parameters: countParameters(entry),
		/** The size of the weight files, which is small for a quantized model. */
		fileBytes: entry.safetensors?.totalFileSize ?? null,
		license:
			tags
				?.find((tag) => tag.startsWith("license:"))
				?.slice("license:".length) ?? null,
	};
}

/** GGUF files only run in llama.cpp, so such a repository can be neither trained nor opened here. */
function isQuantizedOnly({ tags, safetensors }: CatalogEntry): boolean {
	return !!tags?.includes("gguf") && !safetensors;
}

export async function searchHub(
	kind: "models" | "datasets",
	input: z.output<typeof hubSearchInput>,
) {
	const url = new URL(`/api/${kind}`, HUB);
	url.searchParams.set("limit", kind === "models" ? "48" : "24");
	if (input.query) url.searchParams.set("search", input.query);
	url.searchParams.set("sort", input.sort);
	url.searchParams.set("direction", "-1");
	if (input.task && kind === "models")
		url.searchParams.set("pipeline_tag", input.task);
	if (input.author) url.searchParams.set("author", input.author);
	if (kind === "models") {
		if (input.maxParameters)
			url.searchParams.set("num_parameters", `max:${input.maxParameters}`);
		for (const field of ["pipeline_tag", "safetensors", "tags"]) {
			url.searchParams.append("expand[]", field);
		}
	}
	for (const field of ["downloads", "likes", "gated"]) {
		url.searchParams.append("expand[]", field);
	}
	const result = await fetch(url, {
		signal: AbortSignal.timeout(8000),
		redirect: "error",
	});
	if (!result.ok)
		throw new Error(`Hugging Face returned HTTP ${result.status}.`);
	const entries = z.array(z.unknown()).parse(await result.json());
	const { maxParameters = Number.POSITIVE_INFINITY } = input;
	return entries
		.flatMap((entry) => {
			const parsed = catalogEntry.safeParse(entry);
			return parsed.success && !isQuantizedOnly(parsed.data)
				? [toHubEntry(parsed.data)]
				: [];
		})
		.filter(({ parameters }) => (parameters ?? 0) <= maxParameters)
		.slice(0, 24);
}

/** One model by its exact name, for a page that did not come from a search. */
export async function readHubModel(id: string) {
	const result = await fetch(new URL(`/api/models/${id}`, HUB), {
		signal: AbortSignal.timeout(8000),
	});
	if (!result.ok)
		throw new Error(`Hugging Face returned HTTP ${result.status}.`);
	return toHubEntry(catalogEntry.parse(await result.json()));
}

function hubCache() {
	const { HF_HUB_CACHE, HF_HOME } = process.env;
	return (
		HF_HUB_CACHE ||
		join(HF_HOME || join(homedir(), ".cache", "huggingface"), "hub")
	);
}

function cacheFolder(id: string) {
	return `models--${id.replaceAll("/", "--")}`;
}

/** Models with a complete set of weights. An interrupted download is not one. */
export async function listCachedModels(cache = hubCache()) {
	const names = await readdir(cache).catch(() => []);
	const models = await Promise.all(
		names
			.filter((name) => name.startsWith("models--"))
			.map(async (name) => {
				try {
					const root = join(cache, name);
					const revision = (
						await readFile(join(root, "refs", "main"), "utf8")
					).trim();
					if (!/^[a-f0-9]+$/.test(revision)) return null;
					const snapshot = join(root, "snapshots", revision);
					const files = await readdir(snapshot);
					const weights = files.filter((file) => file.endsWith(".safetensors"));
					if (weights.length === 0) return null;
					const [config, sizes] = await Promise.all([
						readFile(join(snapshot, "config.json"), "utf8"),
						// Links into the cache, so a missing file rejects.
						Promise.all(files.map((file) => stat(join(snapshot, file)))),
					]);
					const shards = weights
						.map((file) => /-of-(\d+)\.safetensors$/.exec(file)?.[1])
						.find(Boolean);
					if (shards && weights.length < Number(shards)) return null;
					const { architectures } = z
						.object({ architectures: z.array(z.string()).nullish() })
						.parse(JSON.parse(config));
					return {
						id: name.slice("models--".length).replaceAll("--", "/"),
						status: "downloaded" as const,
						sizeBytes: sizes.reduce((sum, { size }) => sum + size, 0),
						textGeneration: !!architectures?.some((architecture) =>
							/ForCausalLM$|LMHeadModel$|ForConditionalGeneration$/.test(
								architecture,
							),
						),
					};
				} catch {
					return null;
				}
			}),
	);
	return models.filter((model) => model !== null);
}

/** The bytes that a download of this model takes. */
export async function readDownloadSize(id: string) {
	const url = new URL(`/api/models/${id}`, HUB);
	url.searchParams.set("blobs", "true");
	const result = await fetch(url, { signal: AbortSignal.timeout(8000) });
	if (!result.ok)
		throw new Error(`Hugging Face returned HTTP ${result.status}.`);
	const { siblings } = z
		.object({
			siblings: z.array(
				z.object({ rfilename: z.string(), size: z.number().nullish() }),
			),
		})
		.parse(await result.json());
	return siblings
		.filter(({ rfilename }) => !isUnusedFile(rfilename))
		.reduce((sum, { size }) => sum + (size ?? 0), 0);
}

function isUnusedFile(file: string) {
	return UNUSED_FILES.some((pattern) =>
		pattern.startsWith("*")
			? file.endsWith(pattern.slice(1))
			: file.startsWith(pattern.slice(0, -1)),
	);
}

const datasetPreview = z.object({
	features: z.array(z.object({ name: z.string() })),
	rows: z.array(z.object({ row: z.record(z.string(), z.unknown()) })),
});
const datasetSize = z.object({
	size: z.object({
		splits: z.array(
			z.object({
				config: z.string(),
				split: z.string(),
				num_rows: z.number(),
			}),
		),
	}),
});
const datasetSplits = z.object({
	splits: z.array(z.object({ config: z.string(), split: z.string() })),
});

const chatMessages = z
	.array(
		z.union([
			z
				.object({ role: z.string(), content: z.string() })
				.transform(({ role, content }) => `${role}: ${content}`),
			z
				.object({ from: z.string(), value: z.string() })
				.transform(({ from, value }) => `${from}: ${value}`),
		]),
	)
	.min(1);

function previewCell(value: unknown) {
	const messages = chatMessages.safeParse(value);
	const text = messages.success
		? messages.data.join("\n\n")
		: typeof value === "string"
			? value
			: (JSON.stringify(value) ?? "");
	return text.slice(0, 400);
}

/** The first rows, from the same viewer that the dataset page on Hugging Face uses. */
export async function previewDataset(id: string) {
	const read = async (path: string, query: Record<string, string>) => {
		const url = new URL(path, "https://datasets-server.huggingface.co");
		for (const [name, value] of Object.entries(query))
			url.searchParams.set(name, value);
		const result = await fetch(url, { signal: AbortSignal.timeout(10_000) });
		if (!result.ok)
			throw new Error("Hugging Face has no preview for this dataset.");
		return result.json();
	};
	const { splits } = datasetSplits.parse(
		await read("/splits", { dataset: id }),
	);
	const chosen = splits.find(({ split }) => split === "train") ?? splits[0];
	if (!chosen) throw new Error("Hugging Face has no preview for this dataset.");
	const [{ features, rows }, size] = await Promise.all([
		read("/first-rows", { dataset: id, ...chosen }).then((data) =>
			datasetPreview.parse(data),
		),
		read("/size", { dataset: id })
			.then((data) => datasetSize.parse(data).size.splits)
			.catch(() => []),
	]);
	const columns = features.map(({ name }) => name).slice(0, 8);
	return {
		config: chosen.config,
		split: chosen.split,
		/** Null when the fine-tuning recipe cannot read this dataset as it is. */
		format:
			chosen.split === "train" && rows[0] ? datasetFormat(rows[0].row) : null,
		totalRows:
			size.find(
				({ config, split }) =>
					config === chosen.config && split === chosen.split,
			)?.num_rows ?? null,
		columns,
		rows: rows
			.slice(0, 5)
			.map(({ row }) => columns.map((column) => previewCell(row[column]))),
	};
}

type DownloadState =
	| "queued"
	| "downloading"
	| "downloaded"
	| "failed"
	| "offline"
	| "disk-full"
	| "unavailable"
	| "access-required"
	| "canceled";

const EXIT_STATES: Record<number, DownloadState> = {
	0: "downloaded",
	10: "unavailable",
	11: "access-required",
	12: "offline",
	13: "disk-full",
};

// Copies of the weights for other tools. PyTorch and MLX read the Safetensors files.
const UNUSED_FILES = [
	"*.bin",
	"*.gguf",
	"*.h5",
	"*.msgpack",
	"*.onnx",
	"*.onnx_data",
	"*.pt",
	"*.pth",
	"*.tflite",
	"onnx/*",
	"original/*",
];

const downloadScript = `
import errno, sys

try:
    from huggingface_hub import HfApi, snapshot_download
    from huggingface_hub.errors import GatedRepoError, RepositoryNotFoundError
except ImportError:
    sys.exit(10)

OFFLINE = {"ConnectionError", "Timeout", "TransportError", "LocalEntryNotFoundError", "OfflineModeIsEnabled"}

def exit_code(error):
    seen = []
    while error is not None and error not in seen:
        seen.append(error)
        if isinstance(error, OSError) and error.errno in (errno.ENOSPC, errno.EDQUOT):
            return 13
        # By name, because the network library differs between versions.
        if any(kind.__name__ in OFFLINE for kind in type(error).__mro__):
            return 12
        error = error.__cause__ or error.__context__
    return 1

endpoint = "https://huggingface.co"
try:
    # Without a network, snapshot_download can return an unfinished copy as if it were complete.
    HfApi(endpoint=endpoint).model_info(sys.argv[1], timeout=15)
    snapshot_download(repo_id=sys.argv[1], endpoint=endpoint, ignore_patterns=sys.argv[2:])
except (GatedRepoError, RepositoryNotFoundError):
    sys.exit(11)
except Exception as error:
    sys.exit(exit_code(error))
`.trim();

// Newer versions of huggingface_hub keep weights in a store that all models share, and only
// they know which file no other model needs. Revisions can have the same name in two models,
// so the plan gets only this one.
const deleteScript = `
import dataclasses, sys
from huggingface_hub import scan_cache_dir

cache = scan_cache_dir(sys.argv[1])
repos = [repo for repo in cache.repos if repo.repo_type == "model" and repo.repo_id == sys.argv[2]]
only = dataclasses.replace(cache, repos=frozenset(repos))
only.delete_revisions(*[revision.commit_hash for repo in repos for revision in repo.revisions]).execute()
`.trim();

/** Without this, deleting the folder of a model leaves its weights on the disk. */
async function deleteSharedFiles(
	cache: string,
	id: string,
	interpreter: string,
) {
	const hasStore = await stat(
		join(cache, "blobs", ".huggingface-shared-blobs"),
	).catch(() => null);
	if (!hasStore) return;
	try {
		await promisify(execFile)(interpreter, ["-c", deleteScript, cache, id], {
			timeout: 60_000,
		});
	} catch (error) {
		console.warn("[anvil-runs] shared model files were not deleted", error);
	}
}

interface DownloadJob {
	id: string;
	interpreter: string;
	child?: ChildProcess;
	totalBytes: number | null;
	canceled: boolean;
}

/** The bytes of a model that are on the disk, with the files that are not complete. */
async function savedBytes(cache: string, id: string) {
	const blobs = join(cache, cacheFolder(id), "blobs");
	const names = await readdir(blobs).catch(() => []);
	const sizes = await Promise.all(
		names.map((name) =>
			stat(join(blobs, name)).then(
				({ size }) => size,
				() => 0,
			),
		),
	);
	return sizes.reduce((sum, size) => sum + size, 0);
}

/** Downloads one model at a time, in the order of the requests. */
export class HubDownloads {
	private readonly states = new Map<string, DownloadState>();
	private readonly waiting: DownloadJob[] = [];
	private active: DownloadJob | undefined;

	constructor(
		private readonly cache = hubCache(),
		private readonly readSize = readDownloadSize,
	) {}

	/** This session's downloads, then every other model that the machine already has. */
	async list() {
		const { active } = this;
		const [cached, saved] = await Promise.all([
			listCachedModels(this.cache),
			active ? savedBytes(this.cache, active.id) : 0,
		]);
		const known = new Map(cached.map((model) => [model.id, model]));
		return [
			...Array.from(this.states, ([id, status]) => ({
				sizeBytes: null,
				textGeneration: false,
				...known.get(id),
				id,
				status: !this.isPending(id) && known.has(id) ? "downloaded" : status,
				progress:
					active?.id === id && active.totalBytes
						? {
								savedBytes: Math.min(saved, active.totalBytes),
								totalBytes: active.totalBytes,
							}
						: null,
			})),
			...cached
				.filter(({ id }) => !this.states.has(id))
				.map((model) => ({ ...model, progress: null })),
		];
	}

	async remove(id: string, interpreter = "python3") {
		if (this.isPending(id)) return false;
		await deleteSharedFiles(this.cache, id, interpreter);
		await rm(join(this.cache, cacheFolder(id)), {
			recursive: true,
			force: true,
		});
		this.states.delete(id);
		return true;
	}

	start(id: string, interpreter = "python3") {
		if (this.isPending(id)) return;
		if (this.states.size >= MAX_DOWNLOAD_HISTORY && !this.states.has(id)) {
			const oldest = [...this.states.keys()].find(
				(known) => !this.isPending(known),
			);
			if (oldest) this.states.delete(oldest);
		}
		this.states.set(id, "queued");
		this.waiting.push({ id, interpreter, totalBytes: null, canceled: false });
		this.startNext();
	}

	cancel(id: string) {
		const position = this.waiting.findIndex((job) => job.id === id);
		if (position >= 0) {
			this.waiting.splice(position, 1);
			this.states.set(id, "canceled");
		} else if (this.active?.id === id) {
			this.active.canceled = true;
			this.active.child?.kill();
		}
	}

	stop() {
		for (const { id } of [...this.waiting]) this.cancel(id);
		if (this.active) this.cancel(this.active.id);
	}

	private isPending(id: string) {
		return this.active?.id === id || this.waiting.some((job) => job.id === id);
	}

	private startNext() {
		if (this.active) return;
		const job = this.waiting.shift();
		if (!job) return;
		this.active = job;
		this.states.set(job.id, "downloading");
		this.readSize(job.id).then(
			(bytes) => {
				job.totalBytes = bytes;
			},
			() => {},
		);
		const child = spawn(
			job.interpreter,
			["-c", downloadScript, job.id, ...UNUSED_FILES],
			{
				env: {
					...process.env,
					HF_HUB_CACHE: this.cache,
					HF_HUB_DISABLE_PROGRESS_BARS: "1",
				},
				stdio: "ignore",
			},
		);
		job.child = child;
		let spawnFailed = false;
		child.once("error", () => {
			spawnFailed = true;
		});
		child.once("close", (code) => {
			this.states.set(
				job.id,
				job.canceled
					? "canceled"
					: spawnFailed
						? "unavailable"
						: (EXIT_STATES[code ?? 1] ?? "failed"),
			);
			this.active = undefined;
			this.startNext();
		});
	}
}
