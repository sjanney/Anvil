import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	HUB_NAME,
	hubHeader,
	modelFiles,
	ResultUploads,
	withoutLocalPaths,
} from "./result-upload";

let root: string;
let python: string;
let uploads: ResultUploads;

// Stands in for the real package. The name of the repository decides what happens.
const hub = `
import json, os, time

class Info:
    def __init__(self, private, files):
        self.private = private
        self.siblings = [type("File", (), {"rfilename": name}) for name in files]

class Refused(Exception):
    response = type("Response", (), {"status_code": 403})

class CommitOperationAdd:
    def __init__(self, path_in_repo, path_or_fileobj):
        self.entry = [path_in_repo, open(path_or_fileobj).read()]

class HfApi:
    def __init__(self, endpoint=None): pass
    def whoami(self):
        if os.path.exists(os.environ["FAKE_HUB"] + "/signed-out"):
            raise type("LocalTokenNotFoundError", (EnvironmentError,), {})("no token")
        return {"name": "sam"}
    def create_repo(self, repo, private, exist_ok):
        assert private
        if repo == "sam/refused": raise Refused("no write access")
        if repo == "sam/slow":
            while True: time.sleep(0.01)
    def model_info(self, repo):
        return Info(repo != "sam/public", ["a.txt"] if repo == "sam/used" else [".gitattributes"])
    def create_commit(self, repo, operations, commit_message):
        with open(os.environ["FAKE_HUB"] + "/sent.json", "w") as file:
            json.dump([repo, [operation.entry for operation in operations]], file)
`;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "anvil-upload-"));
	mkdirSync(join(root, "huggingface_hub"));
	writeFileSync(join(root, "huggingface_hub", "__init__.py"), hub);
	python = join(root, "python");
	writeFileSync(
		python,
		`#!/bin/sh\nFAKE_HUB='${root}' PYTHONPATH='${root}' exec python3 "$@"\n`,
		{ mode: 0o755 },
	);
	writeFileSync(join(root, "card.md"), "card");
	uploads = new ResultUploads();
});
afterEach(() => {
	uploads.stop();
	rmSync(root, { recursive: true, force: true });
});

async function upload(name: string, account = "sam") {
	uploads.start("run", python, { account, name }, [
		{ path: "README.md", source: join(root, "card.md") },
	]);
	while (uploads.isActive("run")) await Bun.sleep(5);
	return uploads.state("run");
}

test("sends the files to a private repository of the account", async () => {
	expect(await uploads.account(python)).toEqual({ name: "sam" });
	expect(await upload("winner")).toEqual({
		status: "uploaded",
		repo: "sam/winner",
	});
	expect(JSON.parse(readFileSync(join(root, "sent.json"), "utf8"))).toEqual([
		"sam/winner",
		[["README.md", "card"]],
	]);
});

test("sends nothing where it could harm, and says why", async () => {
	const problem = async (name: string, account?: string) => {
		const state = await upload(name, account);
		return state?.status === "failed" ? state.problem : state?.status;
	};
	expect(await problem("used")).toBe("not-empty");
	expect(await problem("public")).toBe("not-private");
	expect(await problem("refused")).toBe("no-write-access");
	expect(await problem("winner", "somebody-else")).toBe("signed-out");
	writeFileSync(join(root, "signed-out"), "");
	expect(await uploads.account(python)).toEqual({ problem: "signed-out" });
	expect(await uploads.account(join(root, "no-python"))).toEqual({
		problem: "no-library",
	});
	expect(await Bun.file(join(root, "sent.json")).exists()).toBe(false);
});

test("a canceled upload stops", async () => {
	const ended = upload("slow");
	uploads.cancel("run");
	expect(await ended).toEqual({ status: "canceled" });
});

test("a model goes without its optimizer, pickles and local paths", async () => {
	const folder = join(root, "checkpoints", "step-2");
	mkdirSync(folder, { recursive: true });
	for (const name of [
		"adapter_model.safetensors",
		"optimizer.safetensors",
		"optimizer.pt",
		"training_args.bin",
		"trainer_state.json",
		"tokenizer.json",
	])
		writeFileSync(join(folder, name), "x");
	writeFileSync(
		join(folder, "adapter_config.json"),
		JSON.stringify({ model: "/work/secret-project/base" }),
	);
	const files = await modelFiles(root, "step-2", "adapter");
	expect(files.map(({ path }) => path)).toEqual([
		"adapter_config.json",
		"adapter_model.safetensors",
		"tokenizer.json",
	]);
	const [config] = await withoutLocalPaths(files, join(root, "safe"), [
		"/work/secret-project",
	]);
	expect(readFileSync(config?.source ?? "", "utf8")).toBe('{"model":"base"}');
});

test("links the model to its base and data only if they are on the Hub", () => {
	const header = hubHeader(
		{
			model: { id: "org/base", revision: "abc" },
			dataset: { id: "data/private.jsonl", revision: null },
		},
		[{ path: "adapter_model.safetensors" }],
	);
	expect(header).toContain('base_model: "org/base"\nlibrary_name: peft\n');
	expect(header).not.toContain("private");
});

test("knows the names that Hugging Face takes", () => {
	const names = ["a", "qwen-4b.v2_x", "-a", "a.", "a--b", "a/b", "a b", ""];
	expect(names.filter((name) => HUB_NAME.test(name))).toEqual([
		"a",
		"qwen-4b.v2_x",
	]);
});
