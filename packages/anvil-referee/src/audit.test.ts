import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type AuditOptions, audit } from "./audit";
import {
	config,
	type ExampleRepo,
	exampleRepo,
	results,
	TRAIN_COMMAND,
} from "./example-repo";
import { markdownReport } from "./report";
import { verdictText } from "./verdict";

let repo: ExampleRepo;

/** A zombie has ended. Some containers never reap one. */
function isRunning(pid: number) {
	try {
		process.kill(pid, 0);
	} catch {
		return false;
	}
	const state = Bun.spawnSync(["ps", "-o", "stat=", "-p", String(pid)]);
	return !state.stdout.toString().trim().startsWith("Z");
}
afterEach(() => repo?.cleanup());

const quiet = { print: () => {}, confirm: async () => true };

function options(log: string, extra: Partial<AuditOptions> = {}): AuditOptions {
	return {
		log,
		cwd: repo.root,
		command: TRAIN_COMMAND,
		question: "final",
		repeats: 3,
		links: [],
		timeoutMinutes: 1,
		yes: true,
		dryRun: false,
		fresh: false,
		...extra,
	};
}

/** Baseline, a real gain, then a change that does nothing but had a lucky logged score. */
function threeCommits() {
	repo = exampleRepo();
	const baseline = repo.commit("baseline", { "config.json": config({}) });
	const real = repo.commit("better schedule", {
		"config.json": config({ quality: 0.95 }),
	});
	const noop = repo.commit("rename a variable", { "notes.txt": "nothing\n" });
	return { baseline, real, noop };
}

test("a real gain holds up and a lucky change that does nothing is not proven", async () => {
	const { baseline, real, noop } = threeCommits();
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1.002000", "1.0", "keep", "baseline"],
			[real, "0.952000", "1.0", "keep", "better schedule"],
			["1234567", "0.990000", "1.0", "discard", "tried GeLU"],
			["2345678", "0.000000", "0.0", "crash", "OOM"],
			[noop, "0.910000", "1.0", "keep", "rename a variable"],
		]),
	);
	const status = repo.git("status", "--porcelain");
	const result = await audit(options(log, { question: "steps" }), quiet);
	expect(result.status).toBe("done");
	expect(result.comparisons.map(verdictText)).toEqual([
		"holds up",
		"not proven: the difference is too small to show with 10 runs",
	]);
	const [, lucky] = result.comparisons;
	expect(lucky?.loggedGain).toBeCloseTo(0.042, 6);
	expect(lucky?.freshGain?.value).toBeCloseTo(0, 6);
	// The runs alternate between the commits, so drift hits all of them alike.
	expect(result.commits.map(({ fresh }) => fresh.length)).toEqual([3, 3, 3]);
	// The checkout, its branch and its worktrees are as they were.
	expect(repo.git("status", "--porcelain")).toBe(status);
	expect(repo.git("rev-parse", "--short=7", "HEAD")).toBe(noop);
	expect(repo.git("worktree", "list").split("\n")).toHaveLength(1);
});

test("judges the final result against the baseline with fresh runs only", async () => {
	repo = exampleRepo();
	const baseline = repo.commit("baseline", { "config.json": config({}) });
	const lucky = repo.commit("add a comment", { "notes.txt": "hi\n" });
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1.012000", "1.0", "keep", "baseline"],
			[lucky, "0.950000", "1.0", "keep", "add a comment"],
		]),
	);
	const result = await audit(options(log), quiet);
	const [judged] = result.comparisons;
	expect(judged?.verdict).toBe("not-proven");
	expect(judged?.loggedGain).toBeCloseTo(0.062, 6);
	expect(result.commits[0]?.fresh).toEqual([1.012, 0.992, 1.004]);
});

test("stops at the run limit and resumes without running anything twice", async () => {
	const { baseline, real } = threeCommits();
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1.0", "1", "keep", "baseline"],
			[real, "0.95", "1", "keep", "better"],
		]),
	);
	const first = await audit(options(log, { maxRuns: 4 }), quiet);
	expect(first.status).toBe("limit");
	expect(first.runsDone).toBe(4);
	const printed: string[] = [];
	const second = await audit(options(log), {
		...quiet,
		print: (line) => printed.push(line),
	});
	expect(second.status).toBe("done");
	expect(second.runsDone).toBe(6);
	expect(printed.filter((line) => line.startsWith("["))).toHaveLength(2);
	expect(printed.join("\n")).toContain("4 already done");
});

test("a crash in one repeat is left out, and the rest still decide", async () => {
	repo = exampleRepo();
	const baseline = repo.commit("baseline", { "config.json": config({}) });
	const better = repo.commit("better", {
		"config.json": config({ quality: 0.9, crashOnSeed: 2 }),
	});
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1.0", "1", "keep", "baseline"],
			[better, "0.9", "1", "keep", "better"],
		]),
	);
	const result = await audit(options(log, { repeats: 4 }), quiet);
	expect(result.commits[1]?.failed).toBe(1);
	expect(result.commits[1]?.fresh).toHaveLength(3);
	expect(result.comparisons[0]?.verdict).toBe("holds-up");
	expect(result.notes).toContain(
		"1 of 8 runs gave no value. They are left out of the verdict.",
	);
});

test("names the files that git does not keep, and links them when asked", async () => {
	repo = exampleRepo();
	writeFileSync(join(repo.root, ".gitignore"), "data/\n");
	const baseline = repo.commit("baseline", {
		"config.json": config({ needsData: true }),
	});
	const better = repo.commit("better", {
		"config.json": config({ needsData: true, quality: 0.9 }),
	});
	mkdirSync(join(repo.root, "data"));
	writeFileSync(join(repo.root, "data/train.txt"), "rows\n");
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1.0", "1", "keep", "baseline"],
			[better, "0.9", "1", "keep", "better"],
		]),
	);
	const failure = await audit(options(log), quiet).catch((error) => error);
	expect(failure.message).toBe(
		"The first run failed with exit code 2, so the audit stopped.",
	);
	expect(failure.hint).toContain("no data/train.txt");
	expect(failure.hint).toContain("not in the copy: data");
	const result = await audit(
		options(log, { links: ["data"], repeats: 2 }),
		quiet,
	);
	expect(result.runsDone).toBe(4);
	expect(existsSync(join(repo.root, "data/train.txt"))).toBe(true);
});

test("explains a metric that never appears", async () => {
	const { baseline, real } = threeCommits();
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1", "1", "keep", "a"],
			[real, "0.9", "1", "keep", "b"],
		]),
	);
	const failure = await audit(
		options(log, { metric: "val_loss" }),
		quiet,
	).catch((error) => error);
	expect(failure.message).toContain("did not print val_loss");
	expect(failure.hint).toContain("val_bpb:          1.012000");
});

test("uses the time of each run as the metric run_seconds", async () => {
	const { baseline, real } = threeCommits();
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1", "1", "keep", "a"],
			[real, "0.9", "1", "keep", "b"],
		]),
	);
	const result = await audit(
		options(log, { command: "true", metric: "run_seconds", repeats: 2 }),
		quiet,
	);
	const fresh = result.commits.flatMap(({ fresh }) => fresh);
	expect(fresh).toHaveLength(4);
	expect(fresh.every((seconds) => seconds > 0 && seconds < 60)).toBe(true);
});

test("says when every run gives the same number", async () => {
	repo = exampleRepo();
	const baseline = repo.commit("baseline", {
		"config.json": config({ ignoreSeed: true }),
	});
	const same = repo.commit("same", { "notes.txt": "x\n" });
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1", "1", "keep", "a"],
			[same, "0.9", "1", "keep", "b"],
		]),
	);
	const result = await audit(options(log, { repeats: 2 }), quiet);
	expect(verdictText(result.comparisons[0] as never)).toStartWith(
		"not proven: every run gave the same number",
	);
	expect(result.notes.join(" ")).toContain("Use ANVIL_SEED in the script");
});

test("a dry run and a refusal run nothing", async () => {
	const { baseline, real } = threeCommits();
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1", "1", "keep", "a"],
			[real, "0.9", "1", "keep", "b"],
		]),
	);
	expect((await audit(options(log, { dryRun: true }), quiet)).runsDone).toBe(0);
	const questions: string[] = [];
	const declined = await audit(options(log, { yes: false }), {
		print: () => {},
		confirm: async (question) => {
			questions.push(question);
			return false;
		},
	});
	expect(declined.status).toBe("declined");
	expect(declined.runsDone).toBe(0);
	expect(questions).toEqual(["Start with one timed run of the baseline?"]);
});

test("Ctrl+C ends the run and its children, and removes the copies", async () => {
	const { baseline, real } = threeCommits();
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1", "1", "keep", "a"],
			[real, "0.9", "1", "keep", "b"],
		]),
	);
	const pidFile = join(repo.root, "..", `${repo.root.split("/").at(-1)}.pid`);
	const controller = new AbortController();
	const watcher = setInterval(() => {
		if (existsSync(pidFile) && readFileSync(pidFile, "utf8").trim())
			controller.abort();
	}, 10);
	const result = await audit(
		options(log, { command: `sleep 30 & echo $! > "${pidFile}"; wait` }),
		{ ...quiet, signal: controller.signal },
	).finally(() => clearInterval(watcher));
	expect(result.status).toBe("stopped");
	const pid = Number(readFileSync(pidFile, "utf8"));
	expect(isRunning(pid)).toBe(false);
	expect(repo.git("worktree", "list").split("\n")).toHaveLength(1);
});

test("the report holds no home folder, user name or values set in the command", async () => {
	const { baseline, real } = threeCommits();
	const log = repo.writeLog(
		"results.tsv",
		results([
			[baseline, "1", "1", "keep", `data from ${homedir()}/datasets`],
			[real, "0.95", "1", "keep", "better | faster"],
		]),
	);
	const result = await audit(
		options(log, {
			command: `HF_TOKEN=hf_secret123 ${TRAIN_COMMAND}`,
			repeats: 2,
		}),
		quiet,
	);
	const report = markdownReport(result, [repo.root]);
	expect(report).not.toContain(homedir());
	expect(report).not.toContain("hf_secret123");
	expect(report).toContain("HF_TOKEN=[removed]");
	expect(report).toContain("data from ~/datasets");
	expect(report).toContain("better \\| faster");
});
