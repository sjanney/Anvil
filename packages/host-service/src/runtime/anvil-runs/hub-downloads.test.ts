import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HubDownloads } from "./hugging-face";

let root: string;
let python: string;
let downloads: HubDownloads;

// Stands in for the real package. The name of the model decides what happens.
const hub = `
import dataclasses, errno, os, time

@dataclasses.dataclass(frozen=True)
class Named:
    repo_id: str
    repo_type: str = "model"
    @property
    def revisions(self): return [type("Revision", (), {"commit_hash": "abc"})]

@dataclasses.dataclass(frozen=True)
class Cache:
    path: str
    repos: frozenset
    def delete_revisions(self, *hashes):
        return Plan(self.path, sorted(repo.repo_id for repo in self.repos), hashes)

@dataclasses.dataclass(frozen=True)
class Plan:
    path: str
    ids: list
    hashes: tuple
    def execute(self):
        with open(os.path.join(self.path, "deleted"), "w") as file:
            file.write(" ".join([*self.ids, *self.hashes]))

def scan_cache_dir(path):
    return Cache(path, frozenset([Named("org/a"), Named("org/a-renamed"), Named("org/a", "dataset")]))

class HfApi:
    def __init__(self, endpoint=None): pass
    def model_info(self, id, timeout=None):
        if id == "org/offline":
            raise ConnectionError("no network")

def snapshot_download(repo_id, **options):
    if repo_id == "org/full":
        try:
            raise OSError(errno.ENOSPC, "No space left on device")
        except OSError as error:
            raise RuntimeError("could not write") from error
    if repo_id == "org/odd":
        raise ValueError("something else")
    if repo_id == "org/slow":
        blobs = os.path.join(os.environ["HF_HUB_CACHE"], "models--org--slow", "blobs")
        os.makedirs(blobs)
        with open(os.path.join(blobs, "a.incomplete"), "w") as file:
            file.write("1234")
        while not os.path.exists(os.environ["HF_HUB_CACHE"] + "/go"):
            time.sleep(0.01)
`;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "anvil-hub-downloads-"));
	mkdirSync(join(root, "huggingface_hub"));
	mkdirSync(join(root, "cache"));
	writeFileSync(join(root, "huggingface_hub", "__init__.py"), hub);
	writeFileSync(
		join(root, "huggingface_hub", "errors.py"),
		"class GatedRepoError(Exception): pass\nclass RepositoryNotFoundError(Exception): pass\n",
	);
	python = join(root, "python");
	writeFileSync(python, `#!/bin/sh\nPYTHONPATH='${root}' exec python3 "$@"\n`, {
		mode: 0o755,
	});
	downloads = new HubDownloads(join(root, "cache"), async () => 10);
});

afterEach(() => {
	downloads.stop();
	rmSync(root, { recursive: true, force: true });
});

const states = async () =>
	Object.fromEntries(
		(await downloads.list()).map(({ id, status }) => [id, status]),
	);

async function until(isDone: () => boolean | Promise<boolean>) {
	while (!(await isDone())) await Bun.sleep(5);
}

test("a failed download says why", async () => {
	for (const name of ["offline", "full", "odd"])
		downloads.start(`org/${name}`, python);
	await until(async () => (await states())["org/odd"] === "failed");
	expect(await states()).toEqual({
		"org/offline": "offline",
		"org/full": "disk-full",
		"org/odd": "failed",
	});
});

test("downloads wait for each other, and show how much is on the disk", async () => {
	const part = join(root, "cache/models--org--slow/blobs/a.incomplete");
	for (const name of ["slow", "next", "unwanted"])
		downloads.start(`org/${name}`, python);
	await until(() => existsSync(part) && Bun.file(part).size === 4);

	const [slow] = await downloads.list();
	expect(slow?.progress).toEqual({ savedBytes: 4, totalBytes: 10 });
	expect(await downloads.remove("org/next")).toBe(false);
	downloads.cancel("org/unwanted");
	expect(await states()).toEqual({
		"org/slow": "downloading",
		"org/next": "queued",
		"org/unwanted": "canceled",
	});

	writeFileSync(join(root, "cache", "go"), "");
	await until(async () => (await states())["org/next"] === "downloaded");
	expect(await states()).toMatchObject({
		"org/slow": "downloaded",
		"org/unwanted": "canceled",
	});
});

test("canceling a download starts the next one", async () => {
	downloads.start("org/slow", python);
	downloads.start("org/next", python);
	downloads.cancel("org/slow");
	await until(async () => (await states())["org/next"] === "downloaded");
	expect(await states()).toMatchObject({ "org/slow": "canceled" });
});

test("deleting a model also deletes its files in the shared store", async () => {
	const cache = join(root, "cache");
	mkdirSync(join(cache, "models--org--a"));
	expect(await downloads.remove("org/a", python)).toBe(true);
	expect(existsSync(join(cache, "deleted"))).toBe(false);

	mkdirSync(join(cache, "models--org--a"));
	mkdirSync(join(cache, "blobs"));
	writeFileSync(join(cache, "blobs", ".huggingface-shared-blobs"), "1\n");
	expect(await downloads.remove("org/a", python)).toBe(true);
	expect(readFileSync(join(cache, "deleted"), "utf8")).toBe("org/a abc");
	expect(existsSync(join(cache, "models--org--a"))).toBe(false);
});
