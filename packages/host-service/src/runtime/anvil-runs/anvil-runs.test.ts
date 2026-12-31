import { Database } from "bun:sqlite";
import { expect, mock, spyOn, test } from "bun:test";
import { EventEmitter } from "node:events";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { experimentResults, runSpecSchema } from "@anvil/core";
import { ProtectedStore, registerSet } from "@anvil/referee";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { AnvilRuns, type AnvilRunsDependencies } from "./anvil-runs";
import { experimentReport } from "./experiment-report";
import { reserveGpus } from "./gpu";
import { KeepAwake } from "./keep-awake";
import type { AgentNotice } from "./notify-agent";

const roomyDisk = { freeDiskBytes: () => null };

function trainingProcess() {
	return Object.assign(new EventEmitter(), {
		stdin: new PassThrough(),
		stdout: new PassThrough(),
		stderr: new PassThrough(),
	});
}

test("serializes runs, cancels the active process, and retains its output", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-runs-"));
	const sqlite = new Database(":memory:");
	try {
		const db = drizzle(sqlite, { schema });
		runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
		db.insert(schema.projects).values({ id: "project", repoPath: root }).run();
		const children: ReturnType<typeof trainingProcess>[] = [];
		const runs = new AnvilRuns(
			db as unknown as HostDb,
			root,
			() => {
				const process = trainingProcess();
				children.push(process);
				return process;
			},
			undefined,
			roomyDisk,
		);
		const spec = runSpecSchema.parse({
			version: 1,
			name: "Regression",
			command: "python3",
		});
		const first = runs.enqueue("project", spec);
		const second = runs.enqueue("project", spec);
		if (!first || !second || !children[0])
			throw new Error("Could not queue the runs");
		expect(first.status).toBe("running");
		expect(second.status).toBe("queued");

		children[0].stdout.write("training output\n");
		expect(runs.cancel(first.id)?.status).toBe("canceling");
		expect(children[0].stdin.writableEnded).toBe(true);
		expect(children).toHaveLength(1);
		children[0].emit("close", null);
		expect(runs.find(first.id)).toMatchObject({
			status: "canceled",
			logTail: "training output\n",
		});
		expect(runs.find(second.id)?.status).toBe("running");
		children[1]?.emit("close", 0);
		await runs.stop();

		const reopened = new AnvilRuns(db as unknown as HostDb, root);
		expect(reopened.find(second.id)).toMatchObject({
			status: "succeeded",
			exitCode: 0,
		});
	} finally {
		sqlite.close();
		rmSync(root, { recursive: true, force: true });
	}
});

function setup(repoPath?: string) {
	const root = mkdtempSync(join(tmpdir(), "anvil-runs-"));
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	db.insert(schema.projects)
		.values({ id: "project", repoPath: repoPath ?? root })
		.run();
	const children: ReturnType<typeof trainingProcess>[] = [];
	const starts: { cwd: string; env: Record<string, string> | undefined }[] = [];
	const open = (
		ready?: Promise<unknown>,
		dependencies?: AnvilRunsDependencies,
	) =>
		new AnvilRuns(
			db as unknown as HostDb,
			root,
			(_spec, cwd, _directory, _configuration, env) => {
				const child = trainingProcess();
				children.push(child);
				starts.push({ cwd, env });
				return child;
			},
			ready,
			{ ...roomyDisk, ...dependencies },
		);
	return {
		root,
		db,
		sqlite,
		children,
		starts,
		open,
		[Symbol.dispose]() {
			sqlite.close();
			rmSync(root, { recursive: true, force: true });
		},
	};
}

const spec = (name: string) =>
	runSpecSchema.parse({ version: 1, name, command: "python3" });

test("starts runs in launch order when they share a timestamp", () => {
	using host = setup();
	const now = spyOn(Date, "now").mockReturnValue(1);
	try {
		const runs = host.open();
		const ids = ["d", "c", "b", "a"];
		for (const id of ids) runs.enqueue("project", spec(id), id);
		for (const [index, id] of ids.entries()) {
			expect(runs.find(id)?.status).toBe("running");
			host.children[index]?.emit("close", 0);
		}
	} finally {
		now.mockRestore();
	}
});

test("finishes a run when a detached process keeps its output open", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("first"), "first");
	runs.enqueue("project", spec("second"), "second");
	host.children[0]?.emit("exit", 0);
	await Bun.sleep(600);
	expect(runs.find("first")?.status).toBe("succeeded");
	expect(runs.find("second")?.status).toBe("running");
});

test("shutdown records the interruption without waiting for the trainer", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("run"), "run");
	host.children[0]?.stdout.write("epoch 1\n");
	await runs.stop();
	expect(host.children[0]?.stdin.writableEnded).toBe(true);
	expect(runs.find("run")).toMatchObject({
		status: "interrupted",
		logTail: "epoch 1\n",
	});
});

test("waits for the previous supervisor and the environment after a restart", async () => {
	using host = setup();
	const previous = Bun.spawn(["sleep", "30"]);
	writeFileSync(join(host.root, "supervisor.pid"), String(previous.pid));
	const row = { projectId: "project", spec: spec("run"), createdAt: 1 };
	host.db
		.insert(schema.anvilTrainingRuns)
		.values([
			{ ...row, id: "running", status: "running" },
			{ ...row, id: "canceling", status: "canceling" },
			{ ...row, id: "queued", status: "queued" },
		])
		.run();
	const environment = Promise.withResolvers<void>();
	const runs = host.open(environment.promise);
	expect(runs.find("running")?.status).toBe("interrupted");
	expect(runs.find("canceling")?.status).toBe("canceled");
	environment.resolve();
	await Bun.sleep(150);
	expect(host.children).toHaveLength(0);
	previous.kill("SIGKILL");
	await previous.exited;
	await Bun.sleep(150);
	expect(runs.find("queued")?.status).toBe("running");
});

test("a project removal cancels its unfinished runs and proposals", () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("active"), "active");
	runs.enqueue("project", spec("queued"), "queued");
	const proposal = runs.proposals.add(
		{ projectId: "project" },
		spec("proposed"),
	);
	runs.cancelProject("project");
	expect(runs.proposals.find(proposal.id)?.status).toBe("declined");
	expect(runs.find("active")?.status).toBe("canceling");
	expect(runs.find("queued")?.status).toBe("canceled");
});

test("a missing project folder fails the run with a clear message", () => {
	using host = setup("/anvil/missing");
	const run = host.open().enqueue("project", spec("run"));
	expect(run).toMatchObject({
		status: "failed",
		logTail: "The project folder does not exist: /anvil/missing",
	});
});

test("an approved proposal starts once and preserves the approved specification", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-proposals-"));
	const sqlite = new Database(":memory:");
	try {
		const db = drizzle(sqlite, { schema });
		runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
		db.insert(schema.projects).values({ id: "project", repoPath: root }).run();
		const process = trainingProcess();
		const started: string[] = [];
		const runs = new AnvilRuns(
			db as unknown as HostDb,
			root,
			(spec) => {
				started.push(spec.name);
				return process;
			},
			undefined,
			roomyDisk,
		);
		const spec = runSpecSchema.parse({
			version: 1,
			name: "Proposed",
			command: "python3",
		});
		const first = runs.proposals.add({ projectId: "project" }, spec);
		expect(runs.find(first.id)).toBeUndefined();
		const approvedSpec = { ...spec, name: "Approved with edits" };
		await Promise.all([
			runs.proposals.approve(first.id, approvedSpec),
			runs.proposals.approve(first.id, approvedSpec),
		]);
		expect(started).toEqual(["Approved with edits"]);
		expect(runs.proposals.find(first.id)?.status).toBe("approved");
		expect(runs.find(first.id)?.spec).toEqual(approvedSpec);
		const second = runs.proposals.add({ projectId: "project" }, spec);
		runs.proposals.decline(second.id);
		await runs.proposals.approve(second.id);
		expect(runs.find(second.id)).toBeUndefined();
		process.emit("close", 0);
		await runs.stop();
	} finally {
		sqlite.close();
		rmSync(root, { recursive: true, force: true });
	}
});

test("lists each run with the results it saved", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("scored"), "scored");
	runs.enqueue("project", spec("silent"), "silent");
	mkdirSync(join(host.root, "scored"), { recursive: true });
	writeFileSync(
		join(host.root, "scored", "metrics.json"),
		JSON.stringify({ val_loss: 0.5 }),
	);
	host.children[0]?.emit("close", 0);
	const metrics = new Map(
		(await runs.outputs.listWithMetrics()).map((run) => [run.id, run.metrics]),
	);
	expect(metrics.get("scored")).toEqual({ val_loss: 0.5 });
	expect(metrics.get("silent")).toBeNull();
});

const GIB = 1024 ** 3;

async function until(check: () => boolean) {
	const deadline = Date.now() + 3000;
	while (!check() && Date.now() < deadline) await Bun.sleep(5);
	expect(check()).toBe(true);
}

test("the queue limit refuses new runs but still answers a repeated launch", () => {
	using host = setup();
	const runs = host.open();
	runs.setLimits({ maxQueuedRuns: 1 });
	runs.enqueue("project", spec("active"), "active");
	runs.enqueue("project", spec("queued"), "queued");
	expect(() => runs.enqueue("project", spec("extra"), "extra")).toThrow(
		"already holds 1 runs",
	);
	expect(runs.enqueue("project", spec("queued"), "queued")?.status).toBe(
		"queued",
	);
});

test("a low disk holds the queue until there is space", () => {
	using host = setup();
	let free = GIB;
	const runs = host.open(undefined, { freeDiskBytes: () => free });
	expect(runs.enqueue("project", spec("run"), "run")?.status).toBe("queued");
	expect(runs.queue().blocked).toBe("disk_low");
	free = 100 * GIB;
	runs.setLimits({});
	expect(runs.find("run")?.status).toBe("running");
	expect(runs.queue().blocked).toBeNull();
});

test("a diverged run stops, keeps the reason, and wakes its agent", async () => {
	using host = setup();
	const agent = {
		terminalId: "terminal",
		workspaceId: "workspace",
		agentId: "claude" as const,
		startedAt: 1,
		lastEventAt: 1,
		lastEventType: "Start",
	};
	const woken: unknown[] = [];
	const runs = host.open(undefined, {
		watchdogMs: 5,
		notifyAgent: (...message) => woken.push(message),
	});
	runs.enqueue("project", spec("run"), "run", { notify: agent });
	writeFileSync(
		join(host.root, "run", "metrics.jsonl"),
		'{"step":1,"loss":2.5}\n{"step":2,"loss":NaN}\n{"step":3,"loss":NaN}\n{"step":4,"loss":NaN}\n',
	);
	await until(() => runs.find("run")?.status === "canceling");
	expect(host.children[0]?.stdin.writableEnded).toBe(true);
	host.children[0]?.emit("close", 0);
	const run = runs.find("run");
	expect(run).toMatchObject({ status: "failed", stopReason: "diverged" });
	expect(run?.logTail).toContain("not a finite number");
	expect(run).not.toHaveProperty("notify");
	expect(woken).toEqual([
		[
			agent,
			{ id: "run", name: "run", status: "failed", stopReason: "diverged" },
		],
	]);
});

test("a run that Anvil was stopping stays failed after a restart", () => {
	using host = setup();
	host.db
		.insert(schema.anvilTrainingRuns)
		.values({
			id: "run",
			projectId: "project",
			spec: spec("run"),
			status: "canceling",
			stopReason: "time_limit",
			createdAt: 1,
		})
		.run();
	expect(host.open().find("run")?.status).toBe("failed");
});

test("resume continues from the newest complete checkpoint", async () => {
	using host = setup();
	const runs = host.open();
	const id = crypto.randomUUID();
	runs.enqueue("project", spec("run"), id);
	const checkpoints = join(host.root, id, "checkpoints");
	mkdirSync(checkpoints);
	for (const [index, name] of [
		"step-2.pt",
		"step-10.pt",
		"step-20.pt.tmp",
	].entries()) {
		writeFileSync(join(checkpoints, name), "");
		utimesSync(join(checkpoints, name), index, index);
	}
	await expect(runs.launcher.resume(id)).rejects.toThrow(
		"Wait for the run to end",
	);
	host.children[0]?.emit("close", 1);
	const resumed = await runs.launcher.resume(id);
	expect(resumed).toMatchObject({ parentRunId: id, status: "running" });
	expect(host.starts[1]?.env?.ANVIL_RESUME_FROM).toBe(
		join(checkpoints, "step-10.pt"),
	);
	await expect(
		runs.launcher.resume(id, { checkpoint: "missing" }),
	).rejects.toThrow("does not exist");
});

test("an experiment enforces its budget and decides itself if the goal is met", async () => {
	using host = setup();
	const runs = host.open();
	const { id } = runs.experiments.start("project", undefined, {
		goal: "Lower the loss",
		metric: "loss",
		direction: "min",
		target: 0.5,
		maxRuns: 2,
		maxMinutes: 60,
	});
	const options = { experimentId: id };
	runs.enqueue("project", spec("first"), "first", options);
	writeFileSync(join(host.root, "first", "metrics.json"), '{"loss":0.9}');
	host.children[0]?.emit("close", 0);
	runs.enqueue("project", spec("second"), "second", options);
	expect(() =>
		runs.enqueue("project", spec("third"), "third", options),
	).toThrow("used all of its runs");
	expect(await runs.experiments.finish(id, "Not there yet")).toMatchObject({
		status: "finished",
		conclusion: "Not there yet",
		budget: { runsLeft: 0 },
		results: { best: { mean: 0.9 }, targetMet: false },
	});
	expect(runs.find("second")?.status).toBe("canceling");
	expect(() => runs.enqueue("project", spec("late"), "late", options)).toThrow(
		"has ended",
	);
});

test("an experiment stops new runs when no run writes its metric", async () => {
	using host = setup();
	const runs = host.open();
	const { id: experimentId } = runs.experiments.start("project", undefined, {
		goal: "Lower the loss",
		metric: "val_loss",
		direction: "min",
		maxRuns: 10,
		maxMinutes: 60,
	});
	const train = async (name: string, metrics: string) => {
		await runs.launcher.launch({ projectId: "project" }, spec(name), {
			id: name,
			experimentId,
		});
		writeFileSync(join(host.root, name, "metrics.json"), metrics);
		host.children.at(-1)?.emit("close", 0);
	};
	await train("first", '{"validation_loss":0.9}');
	await train("second", '{"validation_loss":0.8}');
	await expect(train("third", "{}")).rejects.toThrow(
		"They wrote: validation_loss.",
	);
	expect((await runs.experiments.get(experimentId)).results).toMatchObject({
		best: null,
		otherMetrics: ["validation_loss"],
	});
	writeFileSync(join(host.root, "second", "metrics.json"), '{"val_loss":0.8}');
	await train("third", '{"val_loss":0.7}');
	expect(runs.find("third")?.status).toBe("succeeded");
});

test("the curve of a run knows when each step was reached", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("timed"), "timed");
	writeFileSync(
		join(host.root, "timed", "metrics.jsonl"),
		'{"step":1,"loss":2}\n{"step":9,"loss":1}\n',
	);
	host.children[0]?.emit("close", 0);
	const file = join(host.root, "timed", "step-times.jsonl");
	await until(() => existsSync(file) && readFileSync(file, "utf8") !== "");
	const { samples } = await runs.outputs.progress("timed");
	expect(samples.map(({ seconds }) => typeof seconds)).toEqual([
		"number",
		"number",
	]);
});

test("a test set scores the runs of an experiment", async () => {
	using host = setup();
	const runs = host.open();
	const { experiments, testSets } = runs;
	const examples = [{ prompt: "2 + 2", expected: "4" }];
	testSets.save({ name: "math", scoring: "number", examples });
	const goal = { goal: "Better at sums", maxRuns: 2, maxMinutes: 60 };
	expect(() =>
		experiments.start("project", undefined, {
			...goal,
			testSet: "math",
			direction: "min",
		}),
	).toThrow("number_match");
	expect(() => experiments.start("project", undefined, goal)).toThrow(
		"or a test set",
	);
	const experiment = experiments.start("project", undefined, {
		...goal,
		testSet: "math",
		target: 0.7,
	});
	expect(experiment).toMatchObject({
		metric: "number_match",
		direction: "max",
		testSet: "math@1",
	});
	expect(() => testSets.remove("math")).toThrow("active experiment");

	const experimentId = experiment.id;
	const finish = (
		id: string,
		metrics: object,
		options: Parameters<AnvilRuns["enqueue"]>[3] = {},
	) => {
		runs.enqueue("project", spec(id), id, { experimentId, ...options });
		writeFileSync(join(host.root, id, "metrics.json"), JSON.stringify(metrics));
		host.children.at(-1)?.emit("close", 0);
	};
	const score = (id: string, value: number, testSet: string, run?: string) =>
		finish(
			id,
			{ number_match: value },
			{
				configuration: { recipe: "evaluation", testSet, scoredRunId: run },
			},
		);
	// A run cannot give itself a score.
	finish("first", { number_match: 1 });
	finish("second", {});
	expect((await experiments.get(experimentId)).results.best).toBeNull();

	// The runs are used up, and their scores still count.
	expect(experiments.judgedBy("second", "math@1")).toBe(experimentId);
	expect(experiments.judgedBy("second", "math@2")).toBeUndefined();
	score("score-1", 0.5, "math@1", "first");
	score("score-2", 0.6, "math@1", "second");
	score("score-3", 0.8, "math@1", "second");
	score("other", 1, "math@2", "first");
	const { budget, results, runs: rows } = await experiments.get(experimentId);
	expect(budget.runsLeft).toBe(0);
	expect(results).toMatchObject({
		best: { runIds: ["second"], mean: 0.8 },
		targetMet: true,
	});
	expect(rows.map(({ id, value }) => [id, value])).toEqual([
		["first", 0.5],
		["second", 0.8],
		["other", null],
	]);
	expect(() =>
		runs.enqueue("project", spec("third"), "third", { experimentId }),
	).toThrow("used all of its runs");
	expect(await experiments.setBaseline(experimentId, "score-1")).toMatchObject({
		baselineRunId: "first",
	});
	const { markdown } = await runs.results.experimentReport(experimentId, {
		write: false,
	});
	expect(markdown).toContain("scored with the test set math@1");
	expect(markdown).toContain("Runs: 2 of 2.");
});

test("an experiment reads printed numbers and the time of a run", async () => {
	using host = setup();
	const runs = host.open();
	const start = (metric: string, direction: "min" | "max") =>
		runs.experiments.start("project", undefined, {
			goal: "A faster build",
			metric,
			direction,
			maxRuns: 10,
			maxMinutes: 60,
		}).id;
	const score = start("score", "max");
	runs.enqueue("project", spec("printed"), "printed", { experimentId: score });
	host.children[0]?.stdout.write("building\nMETRIC score=0.7\nscore: 0.75\n");
	await new Promise((resolve) => setImmediate(resolve));
	host.children[0]?.emit("close", 0);
	expect((await runs.experiments.get(score)).results.best?.mean).toBe(0.75);

	const time = start("run_seconds", "min");
	for (const [id, activeMs] of [
		["slow", 4000],
		["fast", 2000],
		["own", 1000],
	] as const) {
		host.db
			.insert(schema.anvilTrainingRuns)
			.values({
				id,
				projectId: "project",
				spec: spec(id),
				status: "succeeded",
				createdAt: 1,
				startedAt: 1,
				activeMs,
				experimentId: time,
			})
			.run();
		mkdirSync(join(host.root, id), { recursive: true });
	}
	// A time that the script reports itself wins over the one that Anvil measured.
	writeFileSync(join(host.root, "own", "metrics.json"), '{"run_seconds":9}');
	const { results } = await runs.experiments.get(time);
	expect(results.candidates.map(({ mean }) => mean)).toEqual([2, 4, 9]);
});

test("the computer stays awake for a run, unless the user turned that off", async () => {
	using host = setup();
	let held = 0;
	const keepAwake = new KeepAwake(() => {
		held++;
		return () => {
			held--;
		};
	});
	const runs = host.open(undefined, { keepAwake });
	runs.enqueue("project", spec("one"), "one");
	expect(held).toBe(1);
	await runs.stop();
	expect(held).toBe(0);

	const again = host.open(undefined, { keepAwake });
	again.setLimits({ keepAwake: false });
	again.enqueue("project", spec("two"), "two");
	expect(held).toBe(0);
	again.setLimits({ keepAwake: true });
	expect(held).toBe(1);
	again.setLimits({ keepAwake: false });
	expect(held).toBe(0);
	await again.stop();
});

test("the list marks the runs whose saved code can be compared", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-repo-"));
	try {
		using host = setup(repo);
		await Bun.$`git init -q && echo old > train.py`.cwd(repo).quiet();
		const runs = host.open();
		const first = await runs.launcher.launch(
			{ projectId: "project" },
			spec("first"),
		);
		writeFileSync(join(repo, "train.py"), "new\n");
		const second = await runs.launcher.launch(
			{ projectId: "project" },
			spec("second"),
		);
		runs.enqueue("project", spec("no code"), "bare");
		if (!first || !second) throw new Error("Could not launch the runs");
		expect(
			new Map(runs.list().map((run) => [run.id, run.hasSavedCode])),
		).toEqual(
			new Map([
				["bare", false],
				[second.id, true],
				[first.id, true],
			]),
		);
		const diff = await runs.code.diff(second.id, first.id);
		expect(diff.patch).toContain("-old\n+new");
		expect(diff.baseline?.snapshot).toBe(first.provenance?.snapshot);
		await runs.stop();
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("the branch of a run says what the run showed, and is made once", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-repo-"));
	try {
		using host = setup(repo);
		await Bun.$`git init -q && echo code > train.py`.cwd(repo).quiet();
		const runs = host.open();
		const run = await runs.launcher.launch(
			{ projectId: "project" },
			spec("Winner"),
		);
		if (!run) throw new Error("Could not launch the run");
		mkdirSync(join(host.root, run.id), { recursive: true });
		writeFileSync(join(host.root, run.id, "metrics.json"), '{"accuracy":0.9}');
		const { branch } = await runs.code.createBranch(run.id);
		const log = await Bun.$`git log -1 --format=%B ${branch}`.cwd(repo).text();
		expect(log).toStartWith("Winner\n\nResults:\n- accuracy: 0.9\n");
		await expect(runs.code.createBranch(run.id)).rejects.toThrow(
			"already has a branch",
		);
		runs.enqueue("project", spec("no code"), "bare");
		await expect(runs.code.createBranch("bare")).rejects.toThrow(
			"no saved code",
		);
		await runs.stop();
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("lists every run with its disk space, the largest first", async () => {
	using host = setup();
	const runs = host.open();
	for (const [id, size] of [
		["small", 10],
		["large", 90_000],
	] as const) {
		runs.enqueue("project", spec(id), id);
		mkdirSync(join(host.root, id, "checkpoints"), { recursive: true });
		writeFileSync(
			join(host.root, id, "checkpoints", "model.bin"),
			"x".repeat(size),
		);
	}
	const sizes = await runs.storage.runSizes();
	expect(sizes.map(({ id }) => id)).toEqual(["large", "small"]);
	expect(sizes[0]?.bytes).toBeGreaterThanOrEqual(90_000);
	await runs.stop();
});

test("a run can be renamed, tagged and pinned, and archived when it ended", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("old"), "old");
	expect(() => runs.label("old", { archived: true })).toThrow("has not ended");
	host.children[0]?.emit("close", 0);
	await until(() => runs.find("old")?.finishedAt !== null);
	runs.label("old", { name: "Best", tags: ["support"], pinned: true });
	expect(runs.label("old", { archived: true })).toMatchObject({
		spec: { name: "Best", command: "python3" },
		tags: ["support"],
		pinnedAt: expect.any(Number),
		archivedAt: expect.any(Number),
	});
	expect(runs.label("old", { archived: false }).archivedAt).toBeNull();

	runs.enqueue("project", spec("new"), "new");
	const ids = (withPinned: boolean) =>
		runs.list(1, withPinned).map(({ id }) => id);
	expect(ids(false)).toEqual(["new"]);
	expect(ids(true)).toEqual(["new", "old"]);
	await runs.stop();
});

test("an agent cannot start the same trial a second time while the first one is open", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-repo-"));
	try {
		using host = setup(repo);
		await Bun.$`git init -q && echo code > train.py && echo rows > a.csv`
			.cwd(repo)
			.quiet();
		const runs = host.open();
		const { id: experimentId } = runs.experiments.start("project", undefined, {
			goal: "Lower the loss",
			metric: "loss",
			direction: "min",
			maxRuns: 10,
			maxMinutes: 60,
		});
		const trial = (name: string, change: object = {}, notify = true) =>
			runs.launcher.launch(
				{ projectId: "project" },
				{ ...spec(name), args: ["train.py"], data: ["a.csv"], ...change },
				{ experimentId, ...(notify && { notify: agent }) },
			);
		const first = await trial("first", { seed: 1 });
		await expect(trial("again", { seed: 1 })).rejects.toThrow(first?.id);
		// Two calls at one time.
		const both = await Promise.allSettled([
			trial("b", { seed: 2 }),
			trial("c", { seed: 2 }),
		]);
		expect(both.map(({ status }) => status).sort()).toEqual([
			"fulfilled",
			"rejected",
		]);
		await trial("other setup", { seed: 1, args: ["train.py", "--lr=1"] });
		// A person can do it on purpose.
		await trial("by hand", { seed: 1 }, false);

		await until(() => !!runs.find(first?.id ?? "")?.provenance?.data);
		writeFileSync(join(repo, "a.csv"), "more rows\n");
		// Seed 2 still waits, so it will read the new rows too.
		await expect(trial("waits", { seed: 2 })).rejects.toThrow("queued");
		writeFileSync(join(repo, "train.py"), "new code\n");
		await trial("new code", { seed: 2 });
		await runs.stop();
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("an exported result holds the code and the scores, and no data", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-repo-"));
	try {
		using host = setup(repo);
		await Bun.$`git init -q && echo code > train.py && echo row > rows.csv`
			.cwd(repo)
			.quiet();
		const runs = host.open();
		const ids: string[] = [];
		for (const seed of [1, 2]) {
			const run = await runs.launcher.launch(
				{ projectId: "project" },
				{
					...spec("Winner"),
					args: ["train.py", `--data=${repo}/rows.csv`],
					seed,
				},
			);
			if (!run) throw new Error("Could not launch the run");
			ids.push(run.id);
			await expect(
				runs.results.export(run.id, { write: false }),
			).rejects.toThrow("Wait for the run to end");
			mkdirSync(join(host.root, run.id), { recursive: true });
			writeFileSync(
				join(host.root, run.id, "metrics.json"),
				JSON.stringify({ accuracy: seed / 10 }),
			);
			await until(() => host.children.length === seed);
			host.children.at(-1)?.emit("close", 0);
			await until(() => runs.find(run.id)?.status === "succeeded");
		}
		const id = ids[1] ?? "";
		const plan = await runs.results.export(id, { write: false });
		expect(existsSync(plan.path)).toBe(false);
		expect(plan.leftOut).toEqual([{ path: "rows.csv", reason: "not-code" }]);

		const { path, files } = await runs.results.export(id, { write: true });
		expect(files).toEqual(plan.files);
		expect(readFileSync(join(path, "code/train.py"), "utf8")).toBe("code\n");
		const card = readFileSync(join(path, "README.md"), "utf8");
		expect(card).toContain("| Winner (this run) | 2 | 0.2 |");
		expect(card).toContain("| Winner | 1 | 0.1 |");
		expect(card).toContain("train.py --data=rows.csv");
		expect(card).toContain(
			"not in this folder. Ask for them, or use your own: `rows.csv`.",
		);
		expect(card).not.toContain("If another seed");
		expect(
			card + readFileSync(join(path, "result.json"), "utf8"),
		).not.toContain(repo);
		await runs.stop();
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("a shared result runs on another computer with its own data", async () => {
	const theirs = mkdtempSync(join(tmpdir(), "anvil-theirs-"));
	const mine = mkdtempSync(join(tmpdir(), "anvil-mine-"));
	try {
		using sender = setup(theirs);
		await Bun.$`git init -q && echo code > train.py && echo row > rows.csv`
			.cwd(theirs)
			.quiet();
		const sending = sender.open();
		const original = await sending.launcher.launch(
			{ projectId: "project" },
			{
				...spec("Winner"),
				args: ["train.py", "--data=rows.csv"],
				data: ["rows.csv"],
				seed: 3,
				gpuCount: undefined,
			},
		);
		if (!original) throw new Error("Could not launch the run");
		mkdirSync(join(sender.root, original.id), { recursive: true });
		writeFileSync(
			join(sender.root, original.id, "metrics.json"),
			JSON.stringify({ accuracy: 0.8 }),
		);
		await until(() => !!sending.find(original.id)?.provenance?.data);
		sender.children[0]?.emit("close", 0);
		await until(() => sending.find(original.id)?.status === "succeeded");
		const { path: folder } = await sending.results.export(original.id, {
			write: true,
		});
		await sending.stop();

		using receiver = setup(mine);
		await Bun.$`git init -q && echo own > own.py`.cwd(mine).quiet();
		const runs = receiver.open();
		const opened = await runs.results.openShared(folder, "project");
		expect(opened).toMatchObject({
			name: "Winner",
			metrics: { accuracy: 0.8 },
			files: [{ path: "train.py", text: "code\n" }],
			missing: ["rows.csv"],
		});
		const start = (
			digest: string,
			startedBy: "user" | "agent" = "user",
			newId?: string,
		) =>
			runs.launcher.rerunShared(folder, "project", digest, {
				startedBy,
				newId,
			});
		await expect(start(opened.digest)).rejects.toThrow("rows.csv");

		writeFileSync(join(mine, "rows.csv"), "other\n");
		expect(await runs.results.openShared(folder, "project")).toMatchObject({
			missing: [],
			changedData: ["rows.csv"],
		});
		await expect(start(opened.digest, "agent")).rejects.toThrow(
			"Only a person",
		);
		writeFileSync(join(folder, "code/train.py"), "changed\n");
		await expect(start(opened.digest)).rejects.toThrow("The folder changed");
		const { digest } = await runs.results.openShared(folder, "project");
		expect(receiver.children).toHaveLength(0);

		const id = crypto.randomUUID();
		const run = await start(digest, "user", id);
		expect(await start(digest, "user", id)).toMatchObject({ id });
		expect(run).toMatchObject({
			spec: { args: ["train.py", `--data=${mine}/rows.csv`], seed: 3 },
			provenance: { exact: true, shared: { metrics: { accuracy: 0.8 } } },
		});
		await until(() => receiver.starts.length === 1);
		const cwd = receiver.starts[0]?.cwd ?? "";
		expect(readFileSync(join(cwd, "train.py"), "utf8")).toBe("changed\n");
		expect(existsSync(join(cwd, "own.py"))).toBe(false);
		expect(existsSync(join(mine, "train.py"))).toBe(false);

		receiver.children[0]?.emit("close", 0);
		await until(() => runs.find(id)?.status === "succeeded");
		await expect(runs.code.createBranch(id)).rejects.toThrow("shared result");
		const { run: again } = await runs.launcher.rerun(id, { seed: 4 });
		expect(again?.provenance).toMatchObject({
			exact: true,
			shared: { name: "Winner" },
		});
		await runs.stop();
	} finally {
		rmSync(theirs, { recursive: true, force: true });
		rmSync(mine, { recursive: true, force: true });
	}
});

test("a resumed run keeps the model and data versions", async () => {
	using host = setup();
	const runs = host.open();
	const id = crypto.randomUUID();
	runs.enqueue("project", spec("run"), id);
	mkdirSync(join(host.root, id, "checkpoints", "step-2"), { recursive: true });
	const versions = {
		model: { id: "org/model", revision: "abc" },
		dataset: { id: "org/data", revision: "def" },
	};
	writeFileSync(
		join(host.root, id, "data_report.json"),
		JSON.stringify({ used: 4, held_out: 2, skipped: {}, ...versions }),
	);
	host.children[0]?.emit("close", 1);
	await runs.launcher.resume(id);
	expect(JSON.parse(host.starts[1]?.env?.ANVIL_PINNED_REVISIONS ?? "")).toEqual(
		versions,
	);
	expect((await runs.outputs.progress(id)).dataReport?.held_out).toBe(2);
});

test("an exact rerun uses the saved code, and a normal rerun reports the change", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-repo-"));
	try {
		using host = setup(repo);
		await Bun.$`git init -q && echo old > train.py && echo old > data.txt`
			.cwd(repo)
			.quiet();
		const runs = host.open();
		const shell = runSpecSchema.parse({
			version: 1,
			name: "run",
			command: "./train.sh",
			seed: 1,
			data: ["data.txt"],
		});
		const first = await runs.launcher.launch({ projectId: "project" }, shell);
		if (!first) throw new Error("Could not launch the run");
		await until(() => runs.find(first.id)?.provenance?.data !== undefined);
		expect(runs.find(first.id)?.provenance?.machine?.cores).toBeGreaterThan(0);
		host.children[0]?.emit("close", 0);
		writeFileSync(join(repo, "train.py"), "new\n");
		writeFileSync(join(repo, "data.txt"), "new\n");
		const normal = await runs.launcher.rerun(first.id, { seed: 2 });
		expect(normal.differences).toMatchObject({
			code: true,
			data: ["data.txt"],
		});
		expect(normal.run?.spec.seed).toBe(2);
		expect(host.starts[1]?.cwd).toBe(repo);
		host.children[1]?.emit("close", 0);
		const exact = await runs.launcher.rerun(first.id, { exact: true });
		expect(exact.run?.parentRunId).toBe(first.id);
		const source = host.starts[2]?.cwd ?? "";
		expect(readFileSync(join(source, "train.py"), "utf8")).toBe("old\n");
		expect(host.starts[2]?.env?.ANVIL_PROJECT_DIR).toBe(repo);
		// The record names the data of the saved copy, which the script reads.
		const exactId = exact.run?.id ?? "";
		await until(() => runs.find(exactId)?.provenance?.data !== undefined);
		expect(runs.find(exactId)?.provenance?.data).toEqual(
			runs.find(first.id)?.provenance?.data,
		);
		expect(exact.differences.data).toEqual([]);
		host.children[2]?.emit("close", 0);

		// The repeat still has its code after the first run is deleted.
		await runs.remove(first.id);
		await Bun.$`git reflog expire --expire=now --all && git gc -q --prune=now`
			.cwd(repo)
			.quiet();
		const again = await runs.launcher.rerun(exactId, { exact: true });
		expect(again.run?.status).toBe("running");
		await runs.stop();
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

const twoGpus = async () => [
	{ index: 0, uuid: "GPU-a", name: "First" },
	{ index: 1, uuid: "GPU-b", name: "Second" },
];

test("GPU runs share the machine, even between two hosts, and wait for a free GPU", async () => {
	using first = setup();
	using second = setup();
	const gpus: AnvilRunsDependencies = {
		discoverGpus: twoGpus,
		reserveGpus: (spec, inventory) =>
			reserveGpus(spec, inventory, join(first.root, "leases")),
	};
	const [a, b] = [first.open(undefined, gpus), second.open(undefined, gpus)];
	const oneGpu = { ...spec("gpu"), gpuCount: 1 };
	a.enqueue("project", spec("cpu"), "cpu");
	a.enqueue("project", oneGpu, "gpu");
	expect(a.find("cpu")?.status).toBe("running");
	await until(() => a.find("gpu")?.status === "running");
	b.enqueue("project", oneGpu, "gpu");
	await until(() => b.find("gpu")?.status === "running");
	expect(a.find("gpu")?.assignedGpuIds).toEqual([0]);
	expect(b.find("gpu")?.assignedGpuIds).toEqual([1]);
	expect(first.starts[0]?.env?.CUDA_VISIBLE_DEVICES).toBe("");
	expect(first.starts[1]?.env?.CUDA_VISIBLE_DEVICES).toBe("GPU-a");

	b.enqueue("project", { ...spec("fixed"), gpuIds: [1] }, "fixed");
	await Bun.sleep(50);
	expect(b.find("fixed")?.status).toBe("queued");
	second.children[0]?.emit("close", 0);
	await until(() => {
		b.setLimits({});
		return b.find("fixed")?.status === "running";
	});
	await Promise.all([a.stop(), b.stop()]);
	expect(a.find("cpu")?.status).toBe("interrupted");
	expect(a.find("gpu")?.status).toBe("interrupted");
});

test("a refused exact rerun leaves no files behind", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-repo-"));
	try {
		using host = setup(repo);
		await Bun.$`git init -q && echo old > train.py`.cwd(repo).quiet();
		const runs = host.open();
		const first = await runs.launcher.launch(
			{ projectId: "project" },
			spec("run"),
		);
		if (!first) throw new Error("Could not launch the run");
		host.children[0]?.emit("close", 0);
		using _price = spyOn(runs.checks, "price").mockRejectedValue(
			new Error("offline"),
		);
		await expect(
			runs.launcher.rerun(first.id, { exact: true, newId: "refused" }),
		).rejects.toThrow("offline");
		expect(existsSync(join(host.root, "refused"))).toBe(false);
		await runs.stop();
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

test("a failed GPU check is tried again, and fails the run only when it goes on", async () => {
	using host = setup();
	let answers = false;
	const discover = mock(async () => {
		if (!answers) throw new Error("nvidia-smi timed out");
		return twoGpus();
	});
	const runs = host.open(undefined, {
		discoverGpus: discover,
		reserveGpus: (spec, inventory) =>
			reserveGpus(spec, inventory, join(host.root, "leases")),
		gpuRetryMs: 1,
	});
	runs.enqueue("project", { ...spec("run"), gpuCount: 1 }, "run");
	await until(() => discover.mock.calls.length > 2);
	expect(runs.find("run")?.status).toBe("queued");
	answers = true;
	await until(() => runs.find("run")?.status === "running");
	await runs.stop();

	using broken = setup();
	const others = broken.open(undefined, {
		discoverGpus: async () => {
			throw new Error("nvidia-smi timed out");
		},
		gpuReadLimitMs: 0,
	});
	others.enqueue("project", { ...spec("run"), gpuCount: 1 }, "run");
	await until(() => others.find("run")?.status === "failed");
	expect(others.find("run")?.logTail).toContain("nvidia-smi timed out");
	await others.stop();
});

test("later runs use a free GPU, but not for as long as they like", async () => {
	for (const gpuOvertakeMs of [60_000, 0]) {
		using host = setup();
		const reserve = mock<typeof reserveGpus>((spec, inventory) =>
			reserveGpus(spec, inventory, join(host.root, "leases")),
		);
		const runs = host.open(undefined, {
			discoverGpus: twoGpus,
			reserveGpus: reserve,
			gpuOvertakeMs,
		});
		const small = { ...spec("small"), gpuCount: 1 };
		runs.enqueue("project", small, "busy");
		await until(() => runs.find("busy")?.status === "running");
		runs.enqueue("project", { ...spec("large"), gpuCount: 2 }, "large");
		runs.enqueue("project", small, "small");
		if (gpuOvertakeMs > 0) {
			await until(() => runs.find("small")?.status === "running");
		} else {
			await until(() => reserve.mock.calls.length > 1);
			await Bun.sleep(20);
			expect(runs.find("small")?.status).toBe("queued");
		}
		expect(runs.find("large")?.status).toBe("queued");
		await runs.stop();
	}
});

test("a run on this machine frees the models of the playground first", async () => {
	using host = setup();
	const runs = host.open();
	const started: number[] = [];
	spyOn(runs.playground, "free").mockImplementation(() => {
		started.push(host.children.length);
	});
	runs.enqueue("project", spec("run"), "run");
	expect(started).toEqual([0]);
	expect(host.children).toHaveLength(1);
	await runs.stop();
});

test("a GPU run fails with a clear message when the machine has no such GPU", async () => {
	using host = setup();
	const runs = host.open(undefined, { discoverGpus: twoGpus });
	runs.enqueue("project", { ...spec("run"), gpuCount: 3 }, "run");
	await until(() => runs.find("run")?.status === "failed");
	expect(runs.find("run")?.logTail).toContain("GPUs are unavailable");
	expect(host.children).toHaveLength(0);
});

test("a run whose GPU reservation is lost stops and fails", async () => {
	using host = setup();
	const lost = new AbortController();
	const release = mock(async () => {});
	const runs = host.open(undefined, {
		discoverGpus: twoGpus,
		reserveGpus: async () => ({
			devices: await twoGpus(),
			compromised: lost.signal,
			release,
		}),
	});
	runs.enqueue("project", { ...spec("run"), gpuCount: 2 }, "run");
	await until(() => runs.find("run")?.status === "running");
	lost.abort();
	expect(runs.find("run")?.status).toBe("canceling");
	host.children[0]?.emit("close", 0);
	expect(runs.find("run")?.status).toBe("failed");
	expect(release).toHaveBeenCalledTimes(1);
});

test("overlapping runs of one experiment share its time budget", async () => {
	using host = setup();
	const runs = host.open(undefined, {
		watchdogMs: 5,
		discoverGpus: twoGpus,
		reserveGpus: (spec, inventory) =>
			reserveGpus(spec, inventory, join(host.root, "leases")),
	});
	const { id: experimentId } = runs.experiments.start("project", undefined, {
		goal: "Lower the loss",
		metric: "loss",
		direction: "min",
		maxRuns: 5,
		maxMinutes: 1,
	});
	for (const id of ["one", "two"])
		runs.enqueue("project", { ...spec(id), gpuCount: 1 }, id, { experimentId });
	await until(() => runs.find("two")?.status === "running");
	host.db
		.insert(schema.anvilTrainingRuns)
		.values({
			id: "earlier",
			projectId: "project",
			spec: spec("earlier"),
			status: "succeeded",
			createdAt: 1,
			startedAt: 1,
			activeMs: 60_000,
			experimentId,
		})
		.run();
	await until(() => runs.find("one")?.stopReason === "budget");
	await until(() => runs.find("two")?.stopReason === "budget");
});

test("a run waits only for the disk space that it needs, and says so", () => {
	using host = setup();
	const runs = host.open(undefined, { freeDiskBytes: () => 2 * 1024 ** 3 });
	runs.enqueue("project", spec("large"), "large");
	runs.enqueue(
		"project",
		{ ...spec("small"), limits: { minFreeDiskGiB: 1 } },
		"small",
	);
	expect(runs.find("small")?.status).toBe("running");
	expect(runs.queue().waiting).toEqual([
		{ id: "large", reason: "disk", neededBytes: 10 * 1024 ** 3 },
	]);
	runs.enqueue(
		"project",
		{ ...spec("own limit"), limits: { minFreeDiskGiB: 5 } },
		"own-limit",
	);
	runs.setLimits({ minFreeDiskGiB: 1 });
	expect(runs.queue().waiting).toEqual([
		{ id: "large", reason: "run", neededBytes: null },
		{ id: "own-limit", reason: "run", neededBytes: null },
	]);
});

test("a launch that asks for a missing GPU is refused at once", async () => {
	using host = setup();
	const runs = host.open(undefined, { discoverGpus: async () => [] });
	await expect(
		runs.launcher.launch(
			{ projectId: "project" },
			{ ...spec("gpu"), gpuCount: 1 },
		),
	).rejects.toThrow("no NVIDIA GPU");
	expect(runs.list()).toHaveLength(0);
});

test("keeps the checkpoints and history that Trainer saved in the project", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-trainer-"));
	try {
		using host = setup(repo);
		const runs = host.open();
		const id = runs.enqueue("project", spec("trainer"))?.id ?? "";
		const folder = join(repo, "out", "checkpoint-2");
		mkdirSync(folder, { recursive: true });
		writeFileSync(join(folder, "config.json"), "{}");
		writeFileSync(join(folder, "model.safetensors"), "weights");
		// On Linux a new file can look a few milliseconds older than the clock.
		const written = new Date(Date.now() + 1000);
		utimesSync(join(folder, "model.safetensors"), written, written);
		writeFileSync(
			join(folder, "trainer_state.json"),
			JSON.stringify({
				global_step: 2,
				log_history: [
					{ step: 1, epoch: 0.5, loss: 2 },
					{ step: 2, epoch: 1, eval_loss: 1.5, eval_runtime: 3 },
				],
			}),
		);
		host.children[0]?.emit("close", 0);
		await until(() => runs.find(id)?.status === "succeeded");
		rmSync(join(repo, "out"), { recursive: true });
		const { samples, checkpoints } = await runs.outputs.progress(id);
		expect(samples).toEqual([
			{ step: 1, values: { loss: 2 } },
			{ step: 2, values: { eval_loss: 1.5 } },
		]);
		expect(checkpoints).toMatchObject([
			{ name: "out-checkpoint-2", format: "model" },
		]);
		expect(await runs.outputs.listWithMetrics()).toMatchObject([
			{ metrics: { loss: 2, eval_loss: 1.5 } },
		]);

		await runs.remove(id);
		expect(runs.find(id)).toBeUndefined();
		expect((await runs.outputs.progress(id)).checkpoints).toEqual([]);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});

const agent = {
	terminalId: "terminal",
	workspaceId: "workspace",
	agentId: "claude" as const,
	startedAt: 1,
	lastEventAt: 1,
	lastEventType: "Stop",
};

test("an agent hears about canceled, interrupted and declined work", async () => {
	using host = setup();
	const heard: string[] = [];
	const notifyAgent = (_: unknown, { id, status }: AgentNotice) =>
		heard.push(`${id} ${status}`);
	const runs = host.open(undefined, { notifyAgent });
	const options = { notify: agent };
	runs.enqueue("project", spec("active"), "active", options);
	runs.enqueue("project", spec("queued"), "queued", options);
	runs.enqueue("project", spec("own"), "own", options);
	runs.cancel("queued");
	runs.cancel("own", agent.terminalId);
	const { id } = runs.proposals.add(
		{ projectId: "project" },
		spec("idea"),
		options,
	);
	runs.proposals.decline(id);
	runs.proposals.decline(id);
	await runs.stop();
	expect(heard).toEqual([
		"queued canceled",
		`${id} declined`,
		"active interrupted",
	]);

	host.db
		.update(schema.anvilTrainingRuns)
		.set({ status: "running" })
		.where(eq(schema.anvilTrainingRuns.id, "active"))
		.run();
	host.open(undefined, { notifyAgent });
	expect(heard.at(-1)).toBe("active interrupted");
	expect(heard).toHaveLength(4);
});

test("a proposal keeps its experiment, and the budget applies when it is approved", async () => {
	using host = setup();
	const runs = host.open();
	const { id: experimentId } = runs.experiments.start("project", undefined, {
		goal: "Lower the loss",
		metric: "loss",
		direction: "min",
		maxRuns: 1,
		maxMinutes: 60,
	});
	const links = { experimentId, hypothesis: "It helps" };
	const first = runs.proposals.add(
		{ projectId: "project" },
		spec("first"),
		links,
	);
	const second = runs.proposals.add(
		{ projectId: "project" },
		spec("second"),
		links,
	);
	const ids = [first.id, second.id];
	const results = await Promise.allSettled(
		ids.map((id) => runs.proposals.approve(id)),
	);
	expect(results.filter(({ status }) => status === "rejected")).toHaveLength(1);
	const started = ids.filter((id) => runs.find(id));
	expect(started).toHaveLength(1);
	expect(runs.find(started[0] ?? "")).toMatchObject(links);
	expect(ids.map((id) => runs.proposals.find(id)?.status).sort()).toEqual([
		"approved",
		"pending",
	]);
	expect(() =>
		runs.proposals.add({ projectId: "project" }, spec("third"), links),
	).toThrow("used all of its runs");
});

test("only a run of the experiment can be its baseline", async () => {
	using host = setup();
	const runs = host.open();
	const { id } = runs.experiments.start("project", undefined, {
		goal: "Lower the loss",
		metric: "loss",
		direction: "min",
		maxRuns: 5,
		maxMinutes: 60,
	});
	runs.enqueue("project", spec("outside"), "outside");
	runs.enqueue("project", spec("inside"), "inside", { experimentId: id });
	expect(() => runs.experiments.setBaseline(id, "outside")).toThrow(
		"not in the experiment",
	);
	expect(await runs.experiments.setBaseline(id, "inside")).toMatchObject({
		baselineRunId: "inside",
	});
});

test("a repeated request with the same new ID starts one run", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("first"), "first");
	host.children[0]?.emit("close", 0);
	const again = () => runs.launcher.rerun("first", { newId: "second" });
	const [first, second] = [await again(), await again()];
	expect(first.run?.id).toBe("second");
	expect(second.run?.id).toBe("second");
	expect(runs.list()).toHaveLength(2);
});

test("an agent hears that the user changed its proposal", async () => {
	using host = setup();
	const heard: string[] = [];
	const runs = host.open(undefined, {
		notifyAgent: (_, { id, status }) => heard.push(`${id} ${status}`),
	});
	const propose = () =>
		runs.proposals.add({ projectId: "project" }, spec("idea"), {
			notify: agent,
		});
	const same = propose();
	await runs.proposals.approve(same.id, spec("idea"));
	const edited = propose();
	await runs.proposals.approve(edited.id, spec("other"));
	expect(heard).toEqual([`${edited.id} edited`]);
});

test("finds data that only the main project folder has", () => {
	using host = setup();
	const worktree = join(host.root, "worktree");
	mkdirSync(worktree);
	host.db
		.insert(schema.workspaces)
		.values({
			id: "workspace",
			projectId: "project",
			worktreePath: worktree,
			branch: "idea",
		})
		.run();
	writeFileSync(join(host.root, "ignored.jsonl"), "{}");
	writeFileSync(join(worktree, "own.jsonl"), "{}");
	const find = (path: string) =>
		host
			.open()
			.folders.findData(
				{ projectId: "project", workspaceId: "workspace" },
				path,
			);
	expect(find("own.jsonl")).toBe("own.jsonl");
	expect(find("ignored.jsonl")).toBe(join(host.root, "ignored.jsonl"));
	expect(find("missing.jsonl")).toBeNull();
});

test("a workspace has an active experiment only when there is exactly one", () => {
	using host = setup();
	const { experiments } = host.open();
	const start = () =>
		experiments.start("project", "workspace", {
			goal: "Lower the loss",
			metric: "loss",
			direction: "min",
			maxRuns: 2,
			maxMinutes: 60,
		});
	expect(experiments.activeIn("workspace")).toBeUndefined();
	const { id } = start();
	expect(experiments.activeIn("workspace")).toBe(id);
	start();
	expect(experiments.activeIn("workspace")).toBeUndefined();
});

test("the report of an experiment links each number to its run, and has no paths of this machine", async () => {
	using host = setup();
	const runs = host.open();
	const id = runs.experiments.start("project", undefined, {
		goal: "Higher accuracy",
		metric: "accuracy",
		direction: "max",
		maxRuns: 10,
		maxMinutes: 60,
	}).id;
	const add = (
		run: string,
		code: string,
		seed: number,
		status: "succeeded" | "failed",
		accuracy?: number,
	) => {
		host.db
			.insert(schema.anvilTrainingRuns)
			.values({
				id: run,
				projectId: "project",
				spec: {
					...spec(code === "a" ? "start" : code === "b" ? "wider" : "broken"),
					seed,
				},
				status,
				createdAt: seed,
				startedAt: seed,
				activeMs: 60_000,
				usdPerHour: code === "b" ? 1.2 : null,
				experimentId: id,
				provenance: { code } as never,
			})
			.run();
		mkdirSync(join(host.root, run), { recursive: true });
		if (accuracy !== undefined)
			writeFileSync(
				join(host.root, run, "metrics.json"),
				JSON.stringify({ accuracy }),
			);
	};
	for (const [seed, value] of [
		[1, 0.5],
		[2, 0.51],
		[3, 0.49],
	] as const)
		add(`a${seed}`, "a", seed, "succeeded", value);
	for (const [seed, value] of [
		[1, 0.6],
		[2, 0.61],
		[3, 0.59],
	] as const)
		add(`b${seed}`, "b", seed, "succeeded", value);
	add("broken", "c", 4, "failed");
	await runs.experiments.finish(
		id,
		`Wider is better. Logs in ${host.root}/logs.`,
	);

	const { markdown, path } = await runs.results.experimentReport(id, {
		write: true,
	});
	expect(markdown).toContain(
		"**wider beat the start, and the gain holds up.**",
	);
	expect(markdown).toContain(
		"- Best: [wider](anvil://training/b1), mean 0.6, from 0.59 to 0.61 over 3 runs: [0.6](anvil://training/b1), [0.61](anvil://training/b2), [0.59](anvil://training/b3).",
	);
	expect(markdown).toContain(
		"1 run did not finish: [broken](anvil://training/broken)",
	);
	expect(markdown).toContain("Rented GPUs: about $0.06.");
	expect(markdown).toContain("> Wider is better. Logs in logs.");
	expect(markdown).not.toContain(host.root);
	expect(readFileSync(path ?? "", "utf8")).toBe(markdown);
});

test("a report says when nothing beat the start", () => {
	const runs = [
		{ id: "a1", seed: 1, value: 0.5, code: "a" },
		{ id: "a2", seed: 2, value: 0.52, code: "a" },
		{ id: "b1", seed: 1, value: 0.49, code: "b" },
		{ id: "b2", seed: 2, value: 0.5, code: "b" },
	];
	const results = experimentResults(
		runs.map(({ id, seed, value, code }) => ({
			id,
			spec: { ...spec(code), seed },
			code,
			data: null,
			status: "succeeded",
			metrics: { accuracy: value },
		})),
		{ metric: "accuracy", direction: "max", target: null },
	);
	const markdown = experimentReport({
		id: "e",
		goal: "Higher accuracy",
		metric: "accuracy",
		direction: "max",
		target: null,
		maxRuns: 4,
		maxMinutes: 60,
		status: "finished",
		conclusion: null,
		createdAt: 0,
		finishedAt: 60_000,
		stalledAt: null,
		results,
		runs: runs.map(({ id, seed, value, code }) => ({
			id,
			name: code === "a" ? "start" : "smaller batch",
			seed,
			status: "succeeded",
			stopReason: null,
			value,
			hypothesis: code === "b" ? "A smaller batch generalizes better" : null,
			conclusion: null,
			activeMs: 30_000,
			usdPerHour: null,
		})),
	});
	expect(markdown).toContain("**Nothing beat the start.**");
	expect(markdown).toContain("1 other setup did not beat it on average.");
	expect(markdown).toContain(
		"- Keep the start. Try a different kind of change: the ones tried here did not beat it.",
	);
	expect(markdown).toContain(
		"| [smaller batch](anvil://training/b1) | 1 | [0.49](anvil://training/b1) | A smaller batch generalizes better |  |",
	);
});

test("a run whose data holds a protected test row is refused, and a near copy is noted", async () => {
	const repo = mkdtempSync(join(tmpdir(), "anvil-repo-"));
	try {
		using host = setup(repo);
		await Bun.$`git init -q`.cwd(repo).quiet();
		const question =
			"A train leaves at nine and travels sixty miles. When does it arrive?";
		writeFileSync(join(repo, "test.txt"), `${question}\nAnother question.\n`);
		registerSet(new ProtectedStore(join(repo, ".git")), {
			root: repo,
			name: "exam",
			file: "test.txt",
		});
		const runs = host.open();
		const withData = (name: string) =>
			runSpecSchema.parse({
				version: 1,
				name,
				command: "python3",
				data: [name],
			});

		writeFileSync(join(repo, "copied.txt"), `Hello.\n${question}\n`);
		const refused = runs.launcher.launch(
			{ projectId: "project" },
			withData("copied.txt"),
		);
		await expect(refused).rejects.toThrow(
			"copied.txt: 1 row is in a protected test set (set exam, line 2).",
		);
		await expect(refused).rejects.not.toThrow("train leaves");
		expect(host.starts).toHaveLength(0);

		writeFileSync(
			join(repo, "near.txt"),
			`${question.replace("nine", "ten")}\n`,
		);
		const run = await runs.launcher.launch(
			{ projectId: "project" },
			withData("near.txt"),
		);
		expect(runs.find(run?.id ?? "")?.logTail).toBe(
			"[anvil] near.txt: 1 row looks like rows of a protected test set (set exam, line 1).\n",
		);
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
});
