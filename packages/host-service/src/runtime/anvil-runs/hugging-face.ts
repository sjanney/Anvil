import { type ChildProcess, spawn } from "node:child_process";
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
});

const catalogEntry = z.object({
	id: hubRepoId,
	downloads: z.number().nonnegative().optional(),
	likes: z.number().nonnegative().optional(),
	pipeline_tag: z.string().optional(),
	gated: z.union([z.boolean(), z.string()]).optional(),
});

export async function searchHub(
	kind: "models" | "datasets",
	input: z.output<typeof hubSearchInput>,
) {
	const url = new URL(`/api/${kind}`, HUB);
	url.searchParams.set("limit", "24");
	if (input.query) url.searchParams.set("search", input.query);
	url.searchParams.set("sort", input.sort);
	url.searchParams.set("direction", "-1");
	if (input.task && kind === "models")
		url.searchParams.set("pipeline_tag", input.task);
	if (kind === "models") url.searchParams.append("expand[]", "pipeline_tag");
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
	return entries.flatMap((entry) => {
		const parsed = catalogEntry.safeParse(entry);
		if (!parsed.success) return [];
		const { id, downloads, likes, pipeline_tag: task, gated } = parsed.data;
		return [
			{
				id,
				downloads: downloads ?? 0,
				likes: likes ?? 0,
				task: task ?? null,
				gated: !!gated,
			},
		];
	});
}

type DownloadState =
	| "downloading"
	| "downloaded"
	| "failed"
	| "unavailable"
	| "access-required"
	| "canceled";

const downloadScript = `
import sys

try:
    from huggingface_hub import snapshot_download
    from huggingface_hub.errors import GatedRepoError, RepositoryNotFoundError
except ImportError:
    sys.exit(10)

try:
    snapshot_download(repo_id=sys.argv[1], endpoint="https://huggingface.co")
except (GatedRepoError, RepositoryNotFoundError):
    sys.exit(11)
except Exception:
    sys.exit(1)
`.trim();

export class HubDownloads {
	private readonly states = new Map<string, DownloadState>();
	private active:
		| { id: string; child: ChildProcess; canceled: boolean }
		| undefined;

	list() {
		return Array.from(this.states, ([id, status]) => ({ id, status }));
	}

	start(id: string, interpreter = "python3") {
		if (this.active) return this.active.id === id;
		if (this.states.size >= MAX_DOWNLOAD_HISTORY && !this.states.has(id)) {
			const oldest = this.states.keys().next().value;
			if (oldest) this.states.delete(oldest);
		}
		this.states.set(id, "downloading");
		const child = spawn(interpreter, ["-c", downloadScript, id], {
			env: { ...process.env, HF_HUB_DISABLE_PROGRESS_BARS: "1" },
			stdio: "ignore",
		});
		const job = { id, child, canceled: false };
		this.active = job;
		let spawnFailed = false;
		child.once("error", () => {
			spawnFailed = true;
		});
		child.once("close", (code) => {
			this.active = undefined;
			const status = job.canceled
				? "canceled"
				: code === 0
					? "downloaded"
					: spawnFailed || code === 10
						? "unavailable"
						: code === 11
							? "access-required"
							: "failed";
			this.states.set(id, status);
		});
		return true;
	}

	cancel(id: string) {
		if (this.active?.id !== id) return;
		this.active.canceled = true;
		this.active.child.kill();
	}

	stop() {
		if (this.active) this.cancel(this.active.id);
	}
}
