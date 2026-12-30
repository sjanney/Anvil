import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setupProblem, TrainingSetup } from "./training-setup";

let root: string;
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "anvil-setup-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Stands in for Python. `venv` puts a copy of it in the new folder, and `pip` runs `install`. */
function fakePython(install: string) {
	const file = join(root, "python");
	writeFileSync(
		file,
		`#!/bin/sh
case "$2 $3" in
	"venv --clear") echo venv >> '${root}/installed'; mkdir -p "$4/bin"; cp "$0" "$4/bin/python";;
	"pip install") echo "$@" >> '${root}/installed'; ${install};;
esac
`,
		{ mode: 0o755 },
	);
	return file;
}

function setup(python: string, chosen: string[] = []) {
	const folder = join(root, "training-python");
	return new TrainingSetup(
		folder,
		async (path) => chosen.push(path) > 0,
		[join(root, "missing"), python],
		async () => ["torch"],
		async (path) => path === join(folder, "bin", "python"),
	);
}

test("installs into its own Python, and then uses that one", async () => {
	const chosen: string[] = [];
	const training = setup(fakePython("exit 0"), chosen);
	await training.start();

	const own = join(root, "training-python", "bin", "python");
	expect(chosen).toEqual([own]);
	expect(readFileSync(join(root, "installed"), "utf8")).toBe(
		"venv\n-m pip install torch\n",
	);
	expect(await training.status(own)).toMatchObject({
		state: "done",
		isReady: true,
	});
});

test("starts from an empty folder after a setup that stopped", async () => {
	const python = fakePython(`test -e '${root}/retry'`);
	const training = setup(python);
	await training.start();
	expect((await training.status("python3")).state).toBe("failed");

	writeFileSync(join(root, "retry"), "");
	await training.start();
	await training.start();
	const steps = readFileSync(join(root, "installed"), "utf8").split("\n");
	expect(steps.filter((step) => step === "venv")).toHaveLength(2);
	expect(steps.filter((step) => step.includes("install"))).toHaveLength(3);
});

test("a failed setup changes nothing and says why", async () => {
	const chosen: string[] = [];
	const training = setup(
		fakePython("echo 'ERROR: No matching version' >&2; echo note; exit 1"),
		chosen,
	);
	await training.start();
	expect(chosen).toEqual([]);
	expect(await training.status("python3")).toEqual({
		state: "failed",
		problem: "other",
		detail: "ERROR: No matching version",
		isReady: false,
	});
	expect(
		setupProblem("OSError: [Errno 28] No space left on device\nERROR: x"),
	).toBe("disk-full");
	expect(
		setupProblem(
			"WARNING: Retrying after connection broken by 'NameResolutionError(...)': /simple/torch/\nERROR: No matching distribution found for torch",
		),
	).toBe("offline");
});

test("cancel ends the processes that pip started", async () => {
	const training = setup(
		fakePython(`sleep 60 & echo $! > '${root}/child'; wait`),
	);
	const ended = training.start();
	while (
		!existsSync(join(root, "child")) ||
		!readFileSync(join(root, "child"), "utf8").trim()
	)
		await Bun.sleep(5);
	training.cancel();
	await ended;

	expect((await training.status("python3")).state).toBe("canceled");
	const child = Number(readFileSync(join(root, "child"), "utf8"));
	// The system can take a moment to remove an ended process.
	const isRunning = () => {
		try {
			return !/\bZ\b/.test(
				Bun.spawnSync(["ps", "-o", "stat=", "-p", String(child)])
					.stdout.toString()
					.trim() || "Z",
			);
		} catch {
			return false;
		}
	};
	while (isRunning()) await Bun.sleep(5);
});

test("asks for a newer Python when there is none", async () => {
	const training = setup(join(root, "also-missing"));
	await training.start();
	expect(await training.status("python3")).toMatchObject({
		state: "failed",
		problem: "python",
	});
});
