import { type ChildProcess, spawn } from "node:child_process";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { CheckpointFormat } from "@anvil/core";
import { hubRepoId } from "./hugging-face";
import { shareableText } from "./share-safe";

/** A repository name on Hugging Face, without the account. */
export const HUB_NAME = /^(?![.-])(?!.*(?:--|\.\.))[\w.-]{1,96}(?<![.-])$/;
/** What another program needs to open the model. The optimizer and pickles stay out. */
const MODEL_FILES =
	/^(?:(?:model|adapter_model|adapters)(?:-\d+-of-\d+)?\.safetensors|(?:model\.safetensors\.index|config|adapter_config|generation_config|tokenizer|tokenizer_config|special_tokens_map|added_tokens|vocab|chat_template|preprocessor_config|processor_config)\.json|chat_template\.jinja|merges\.txt|tokenizer\.model)$/;

export type UploadProblem =
	| "no-library"
	| "signed-out"
	| "offline"
	| "no-write-access"
	| "not-empty"
	| "not-private"
	| "failed";

export type UploadState =
	| { status: "uploading"; repo: string }
	| { status: "canceled" }
	| { status: "failed"; problem: UploadProblem }
	| { status: "uploaded"; repo: string };

const EXIT_PROBLEMS: Record<number, UploadProblem> = {
	10: "no-library",
	11: "signed-out",
	12: "offline",
	14: "not-empty",
	15: "not-private",
	16: "no-write-access",
};

// The library reads the sign-in of `hf auth login`. Anvil never sees the token.
const uploadScript = `
import json, sys

try:
    from huggingface_hub import CommitOperationAdd, HfApi
except ImportError:
    sys.exit(10)

OFFLINE = {"ConnectionError", "Timeout", "TransportError", "OfflineModeIsEnabled"}
SIGNED_OUT = {"LocalTokenNotFoundError"}

def exit_code(error, denied):
    seen = []
    while error is not None and error not in seen:
        seen.append(error)
        # By name, because the network library differs between versions.
        names = {kind.__name__ for kind in type(error).__mro__}
        status = getattr(getattr(error, "response", None), "status_code", None)
        if names & SIGNED_OUT or status == 401:
            return 11
        if status == 403:
            return denied
        if names & OFFLINE:
            return 12
        error = error.__cause__ or error.__context__
    return 1

job = json.load(sys.stdin)
try:
    api = HfApi(endpoint=job["endpoint"])
    account = api.whoami()["name"]
    if "name" in job:
        # The person agreed to this account, and not to another one.
        if account != job["account"]:
            sys.exit(11)
        repo = f"{account}/{job['name']}"
        # Never public, and never over something that the person already has there.
        api.create_repo(repo, private=True, exist_ok=True)
        info = api.model_info(repo)
        if not info.private:
            sys.exit(15)
        if any(file.rfilename != ".gitattributes" for file in info.siblings or []):
            sys.exit(14)
        api.create_commit(
            repo,
            [CommitOperationAdd(path_in_repo=path, path_or_fileobj=source) for path, source in job["files"]],
            commit_message="Upload from Anvil",
        )
except Exception as error:
    print(f"{type(error).__name__}: {error}", file=sys.stderr)
    sys.exit(exit_code(error, 16))
print(json.dumps({"account": account}))
`.trim();

interface UploadFile {
	/** Its place in the repository. */
	path: string;
	source: string;
}

interface Job {
	child: ChildProcess;
	canceled: boolean;
}

/** Sends results to the person's own account. One upload for each run at a time. */
export class ResultUploads {
	private readonly states = new Map<string, UploadState>();
	private readonly jobs = new Map<string, Job>();

	constructor(private readonly endpoint = "https://huggingface.co") {}

	state(id: string): UploadState | null {
		return this.states.get(id) ?? null;
	}

	/** The account that `hf auth login` signed in on this computer. */
	async account(
		interpreter: string,
	): Promise<{ name: string } | { problem: UploadProblem }> {
		const { done } = this.run(interpreter, {});
		const { code, output } = await done;
		if (code !== 0) return { problem: EXIT_PROBLEMS[code ?? 1] ?? "failed" };
		return { name: JSON.parse(output).account };
	}

	isActive(id: string) {
		return this.jobs.has(id);
	}

	start(
		id: string,
		interpreter: string,
		repo: { account: string; name: string },
		files: UploadFile[],
	) {
		const label = `${repo.account}/${repo.name}`;
		this.states.set(id, { status: "uploading", repo: label });
		const { child, done } = this.run(interpreter, {
			account: repo.account,
			name: repo.name,
			files: files.map(({ path, source }) => [path, source]),
		});
		const job: Job = { child, canceled: false };
		this.jobs.set(id, job);
		void done.then(({ code, errors }) => {
			this.jobs.delete(id);
			if (job.canceled) return this.states.set(id, { status: "canceled" });
			if (code === 0)
				return this.states.set(id, { status: "uploaded", repo: label });
			console.warn("[anvil-runs] the upload failed:", errors.slice(-2000));
			return this.states.set(id, {
				status: "failed",
				problem: EXIT_PROBLEMS[code ?? 1] ?? "failed",
			});
		});
	}

	cancel(id: string) {
		const job = this.jobs.get(id);
		if (!job) return;
		job.canceled = true;
		job.child.kill();
	}

	stop() {
		for (const id of this.jobs.keys()) this.cancel(id);
	}

	private run(interpreter: string, job: object) {
		const child = spawn(interpreter, ["-c", uploadScript], {
			env: { ...process.env, HF_HUB_DISABLE_PROGRESS_BARS: "1" },
			stdio: ["pipe", "pipe", "pipe"],
		});
		let output = "";
		let errors = "";
		child.stdout.on("data", (chunk) => {
			output += chunk;
		});
		child.stderr.on("data", (chunk) => {
			errors = (errors + chunk).slice(-10_000);
		});
		// Python can end before it reads its input.
		child.stdin.on("error", () => {});
		child.stdin.end(JSON.stringify({ endpoint: this.endpoint, ...job }));
		const done = new Promise<{
			code: number | null;
			output: string;
			errors: string;
		}>((resolve) => {
			child.once("error", () => resolve({ code: 10, output, errors }));
			child.once("close", (code) => resolve({ code, output, errors }));
		});
		return { child, done };
	}
}

/** The files of a checkpoint that make a model somebody can open. */
export async function modelFiles(
	runDir: string,
	name: string,
	format: CheckpointFormat | null,
) {
	const path = join(runDir, "checkpoints", name);
	if (format === null) return [];
	const files =
		format === "tiny-text"
			? [{ path: name, source: path }]
			: (await readdir(path))
					.filter((file) => MODEL_FILES.test(file))
					.sort()
					.map((file) => ({ path: file, source: join(path, file) }));
	return Promise.all(
		files.map(async (file) => ({
			...file,
			bytes: (await stat(file.source)).size,
		})),
	);
}

/** Takes paths of this computer out of the settings of a model. */
export async function withoutLocalPaths(
	files: UploadFile[],
	folder: string,
	projectPaths: readonly string[],
): Promise<UploadFile[]> {
	return Promise.all(
		files.map(async (file) => {
			if (!/(^|_)config\.json$/.test(file.path)) return file;
			const source = join(folder, file.path);
			await mkdir(dirname(source), { recursive: true });
			await writeFile(
				source,
				shareableText(await readFile(file.source, "utf8"), projectPaths),
			);
			return { path: file.path, source };
		}),
	);
}

/** What Hugging Face reads to link a model to its base and its data. */
export function hubHeader(
	report: {
		model?: { id: string; revision: string | null };
		dataset?: { id: string; revision: string | null };
	} | null,
	files: readonly { path: string }[],
) {
	// Only something from the Hub has a revision. A folder of this computer has none.
	const onHub = (item?: { id: string; revision: string | null }) =>
		item?.revision && hubRepoId.safeParse(item.id).success ? item.id : null;
	const model = onHub(report?.model);
	const dataset = onHub(report?.dataset);
	const has = (name: string) => files.some(({ path }) => path === name);
	return [
		"---",
		...(model ? [`base_model: ${JSON.stringify(model)}`] : []),
		...(dataset ? ["datasets:", `- ${JSON.stringify(dataset)}`] : []),
		...(has("adapter_model.safetensors")
			? ["library_name: peft"]
			: has("adapters.safetensors")
				? ["library_name: mlx"]
				: []),
		"tags:",
		"- anvil",
		"---",
		"",
		"",
	].join("\n");
}
