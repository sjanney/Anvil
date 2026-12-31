import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	rmSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import { runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { AnvilRuns } from "./anvil-runs";
import { evaluationSpec } from "./local-model";

/** A queue with fake training processes, in folders that the test removes. */
function setup() {
	const root = mkdtempSync(join(tmpdir(), "anvil-checkpoints-"));
	const repo = mkdtempSync(join(tmpdir(), "anvil-project-"));
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	db.insert(schema.projects).values({ id: "project", repoPath: repo }).run();
	const children: EventEmitter[] = [];
	const open = (ready?: Promise<unknown>) =>
		new AnvilRuns(
			db as unknown as HostDb,
			root,
			() => {
				const child = Object.assign(new EventEmitter(), {
					stdin: new PassThrough(),
					stdout: new PassThrough(),
					stderr: new PassThrough(),
				});
				children.push(child);
				return child;
			},
			ready,
			{
				freeDiskBytes: () => null,
				discoverGpus: async () => [],
				reserveGpus: async () => ({
					devices: [{ index: 0, uuid: "gpu", name: "GPU", memoryMiB: null }],
					compromised: new AbortController().signal,
					release: async () => {},
				}),
			},
		);
	return {
		root,
		repo,
		db,
		children,
		open,
		[Symbol.dispose]() {
			sqlite.close();
			rmSync(root, { recursive: true, force: true });
			rmSync(repo, { recursive: true, force: true });
		},
	};
}

const spec = (name: string, rest = {}) =>
	runSpecSchema.parse({ version: 1, name, command: "python3", ...rest });

async function until(done: () => unknown) {
	for (let tries = 0; tries < 400 && !done(); tries += 1) await Bun.sleep(5);
	expect(done()).toBeTruthy();
}

/** What Trainer saves. A score makes it comparable with the others. */
function checkpoint(
	folder: string,
	step: number,
	loss?: number,
	others: Record<string, number> = {},
) {
	mkdirSync(folder, { recursive: true });
	writeFileSync(join(folder, "config.json"), "{}");
	writeFileSync(join(folder, "model.safetensors"), "weights");
	// On Linux a new file can look a few milliseconds older than the clock.
	const written = new Date(Date.now() + 1000);
	utimesSync(join(folder, "model.safetensors"), written, written);
	writeFileSync(
		join(folder, "trainer_state.json"),
		JSON.stringify({
			global_step: step,
			log_history:
				loss === undefined ? [] : [{ step, eval_loss: loss, ...others }],
		}),
	);
}

const names = async (runs: AnvilRuns, id: string) =>
	(await runs.outputs.progress(id)).checkpoints.map(({ name }) => name);

test("resume continues from the highest step, not from the last copy", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("trainer"), "run");
	// Copies made in name order: the one of step 500 has the newest time.
	for (const [time, step] of [1000, 1500, 500].entries()) {
		const folder = join(
			host.root,
			"run",
			"checkpoints",
			`out-checkpoint-${step}`,
		);
		checkpoint(folder, step);
		utimesSync(folder, time + 1, time + 1);
	}
	host.children[0]?.emit("close", 1);
	await until(() => runs.find("run")?.status === "failed");
	const resumed = await runs.launcher.resume("run");
	expect(resumed?.spec.resume?.checkpoint).toBe("out-checkpoint-1500");
	await runs.stop();
});

test("shows the checkpoints of a run that was interrupted by a quit", async () => {
	using host = setup();
	const first = host.open();
	first.enqueue("project", spec("trainer"), "run");
	checkpoint(join(host.repo, "out", "checkpoint-2"), 2);
	await first.stop();
	const runs = host.open();
	await until(() => runs.find("run")?.logTail.includes("Saved 1 checkpoint"));
	expect(await names(runs, "run")).toEqual(["out-checkpoint-2"]);
	await runs.stop();
});

test("a run with 180 checkpoints shows its last and its best one", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("long"), "run");
	for (let step = 50; step <= 9000; step += 50)
		checkpoint(
			join(host.root, "run", "checkpoints", `step-${step}`),
			step,
			step === 50 ? 0.1 : 1,
		);
	const { checkpoints } = await runs.outputs.progress("run");
	expect(checkpoints[0]?.name).toBe("step-9000");
	expect(checkpoints.filter(({ best }) => best)).toMatchObject([
		{ name: "step-50", validationLoss: 0.1 },
	]);
	expect((await runs.outputs.artifacts("run")).checkpoints).toContain(
		"step-9000",
	);
	await runs.stop();
});

test("keeps a model that a run uses, but not one with a longer name", async () => {
	using host = setup();
	const runs = host.open();
	const removed: string[] = [];
	runs.modelDownloads.remove = async (id) => {
		removed.push(id);
		return true;
	};
	await runs.launcher.launch(
		{ projectId: "project" },
		spec("Tune", { args: ["-c", "script", "--model=org/model-large"] }),
	);
	await expect(runs.removeModel("org/model-large")).rejects.toThrow(
		'The run "Tune" uses this model.',
	);
	expect(await runs.removeModel("org/model")).toBe(true);

	await until(() => host.children.length > 0);
	host.children[0]?.emit("close", 0);
	await until(() => runs.list()[0]?.status === "succeeded");
	expect(await runs.removeModel("org/model-large")).toBe(true);
	expect(removed).toEqual(["org/model", "org/model-large"]);
	await runs.stop();
});

test("does not guess the owner of a checkpoint of two runs side by side", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("silent"), "silent");
	runs.enqueue("project", spec("writer", { gpuCount: 1 }), "writer");
	await until(() => host.children.length === 2);
	const folder = join(host.repo, "out", "checkpoint-2");
	checkpoint(folder, 2);
	host.children[0]?.emit("close", 0);
	await until(() => runs.find("silent")?.status === "succeeded");
	expect(await names(runs, "silent")).toEqual([]);
	expect(runs.find("silent")?.logTail).toContain('the run "writer"');
	expect(existsSync(join(folder, "model.safetensors"))).toBe(true);
	await runs.stop();
});

test("copies a checkpoint with its subfolders, and follows no link out of it", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("deepspeed"), "run");
	const folder = join(host.repo, "out", "checkpoint-2");
	checkpoint(folder, 2);
	mkdirSync(join(folder, "global_step2"));
	writeFileSync(join(folder, "global_step2", "optimizer.pt"), "state");
	symlinkSync(host.repo, join(folder, "outside"));
	// The final model holds the checkpoint folders. Each one is listed on its own.
	writeFileSync(join(host.repo, "out", "config.json"), "{}");
	writeFileSync(join(host.repo, "out", "model.safetensors"), "weights");
	const written = new Date(Date.now() + 2000);
	utimesSync(join(host.repo, "out", "model.safetensors"), written, written);
	host.children[0]?.emit("close", 0);
	await until(() => runs.find("run")?.status === "succeeded");
	const saved = join(host.root, "run", "checkpoints");
	expect(readdirSync(join(saved, "out-checkpoint-2")).sort()).toEqual([
		"config.json",
		"global_step2",
		"model.safetensors",
		"trainer_state.json",
	]);
	expect(
		existsSync(join(saved, "out-checkpoint-2", "global_step2", "optimizer.pt")),
	).toBe(true);
	expect(existsSync(join(saved, "out", "checkpoint-2"))).toBe(false);
	expect(await names(runs, "run")).toEqual(["out", "out-checkpoint-2"]);
	await runs.stop();
});

test("removes old checkpoints only when asked, and never one that is needed", async () => {
	using host = setup();
	const runs = host.open();
	const id = "0b8a6c9e-9d5e-4f55-9a54-0d4b3c1a2f10";
	runs.enqueue("project", spec("run"), id);
	const saved = join(host.root, id, "checkpoints");
	const losses = [0.5, 0.4, 0.1, 0.3, 0.6, 0.7, 0.8];
	for (const [index, loss] of losses.entries())
		checkpoint(join(saved, `step-${index + 1}`), index + 1, loss);
	// Nothing says how good this one is, so it may be the best.
	checkpoint(join(saved, "final"), 0);
	rmSync(join(saved, "final", "trainer_state.json"));
	runs.setLimits({ keepLastCheckpoints: 2 });
	await runs.checkpoints.keep(id, "step-1", true);
	runs.proposals.add(
		{ projectId: "project" },
		spec("later", { resume: { runId: id, checkpoint: "step-2" } }),
	);
	host.children[0]?.emit("close", 0);
	await until(() => runs.find(id)?.status === "succeeded");
	expect(readdirSync(saved).sort()).toEqual([
		"final",
		"step-1",
		"step-2",
		"step-3",
		"step-6",
		"step-7",
	]);
	expect(runs.find(id)?.logTail).toContain("Removed 2 old checkpoint(s)");
	await runs.stop();
});

test("a cleanup keeps the best, the last, the kept and the needed checkpoint of ended runs", async () => {
	using host = setup();
	const runs = host.open();
	const id = "0b8a6c9e-9d5e-4f55-9a54-0d4b3c1a2f11";
	runs.enqueue("project", spec("ended"), id);
	const saved = join(host.root, id, "checkpoints");
	for (const [index, loss] of [0.5, 0.4, 0.1, 0.3, 0.6, 0.7].entries())
		checkpoint(join(saved, `step-${index + 1}`), index + 1, loss);
	host.children[0]?.emit("close", 0);
	await until(() => runs.find(id)?.status === "succeeded");
	await runs.checkpoints.keep(id, "step-1", true);
	runs.proposals.add(
		{ projectId: "project" },
		spec("later", { resume: { runId: id, checkpoint: "step-2" } }),
	);
	runs.enqueue("project", spec("training"), "training");
	const busy = join(host.root, "training", "checkpoints");
	for (const step of [1, 2, 3])
		checkpoint(join(busy, `step-${step}`), step, step);

	const listed = await runs.removeOldCheckpoints({ onlyList: true });
	expect(listed).toMatchObject({ runs: 1, checkpoints: 2 });
	expect(listed.bytes).toBeGreaterThan(0);
	expect(readdirSync(saved)).toHaveLength(6);

	expect(await runs.removeOldCheckpoints({ onlyList: false })).toEqual(listed);
	expect(readdirSync(saved).sort()).toEqual([
		"step-1",
		"step-2",
		"step-3",
		"step-6",
	]);
	expect(readdirSync(busy)).toHaveLength(3);
	await runs.stop();
});

test("removes nothing when no checkpoint has a score", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("run"), "run");
	const saved = join(host.root, "run", "checkpoints");
	for (const step of [1, 2, 3]) checkpoint(join(saved, `step-${step}`), step);
	runs.setLimits({ keepLastCheckpoints: 1 });
	host.children[0]?.emit("close", 0);
	await until(() => runs.find("run")?.status === "succeeded");
	expect(readdirSync(saved)).toHaveLength(3);
	await runs.stop();
});

test("opens the checkpoints of runs older than the newest 100", async () => {
	using host = setup();
	const runs = host.open();
	host.db
		.insert(schema.anvilTrainingRuns)
		.values(
			Array.from({ length: 101 }, (_, index) => ({
				id: `run-${index}`,
				projectId: "project",
				spec: spec("old"),
				status: "succeeded" as const,
				createdAt: index,
				finishedAt: index,
			})),
		)
		.run();
	checkpoint(join(host.root, "run-0", "checkpoints", "step-1"), 1);
	expect(await runs.checkpoints.open()).toMatchObject([
		{ runId: "run-0", name: "step-1" },
	]);
	await runs.stop();
});

test("keeps a run that a waiting evaluation needs, and names it", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("trained"), "trained");
	const folder = join(host.root, "trained", "checkpoints", "step-1");
	checkpoint(folder, 1);
	host.children[0]?.emit("close", 0);
	runs.enqueue("project", spec("busy"), "busy");
	runs.enqueue(
		"project",
		evaluationSpec(
			{
				name: "Held-out check",
				examples: [{ prompt: "a", expected: "b" }],
				scoring: "exact",
			},
			{ model: folder },
		),
		"eval",
	);
	await expect(runs.remove("trained")).rejects.toThrow("Held-out check");
	await expect(runs.removeCheckpoint("trained", "step-1")).rejects.toThrow(
		"Held-out check",
	);
	expect(existsSync(folder)).toBe(true);
	runs.cancel("eval");
	await runs.remove("trained");
	expect(existsSync(folder)).toBe(false);
	await runs.stop();
});

test("ranks checkpoints by the metric of the goal, not by one with a similar name", async () => {
	using host = setup();
	const runs = host.open();
	const prune = async (id: string, metric: string | null) => {
		const experimentId = metric
			? runs.experiments.start("project", undefined, {
					goal: "Improve it",
					metric,
					direction: "min",
					maxRuns: 5,
					maxMinutes: 60,
				}).id
			: undefined;
		runs.enqueue("project", spec(id), id, { experimentId });
		const saved = join(host.root, id, "checkpoints");
		// The auxiliary loss comes first and improves while the real one gets worse.
		for (const [step, val_loss] of [
			[1, 0.1],
			[2, 0.5],
			[3, 0.9],
		] as const) {
			checkpoint(join(saved, `step-${step}`), step);
			writeFileSync(
				join(saved, `step-${step}`, "trainer_state.json"),
				JSON.stringify({
					global_step: step,
					log_history: [{ step, val_aux_loss: 1 - val_loss, val_loss }],
				}),
			);
		}
		host.children.at(-1)?.emit("close", 0);
		await until(() => runs.find(id)?.status === "succeeded");
		if (experimentId) runs.experiments.stop(experimentId);
		return readdirSync(saved).sort();
	};
	runs.setLimits({ keepLastCheckpoints: 1 });
	expect(await prune("no-goal", null)).toEqual(["step-1", "step-3"]);
	expect(await prune("goal", "val_loss")).toEqual(["step-1", "step-3"]);
	// The checkpoints say nothing about this metric, so any of them can be best.
	expect(await prune("unmeasured", "test_accuracy")).toHaveLength(3);
	await runs.stop();
});

test("a cancel or a quit while checkpoints are copied keeps the result", async () => {
	for (const how of ["cancel", "stop"] as const) {
		using host = setup();
		const runs = host.open();
		runs.enqueue("project", spec("run"), "run");
		checkpoint(join(host.repo, "out", "checkpoint-2"), 2);
		host.children[0]?.emit("close", 0);
		expect(runs.find("run")?.status).toBe("running");
		if (how === "cancel") runs.cancel("run");
		else await runs.stop();
		await until(() => runs.find("run")?.finishedAt);
		expect(runs.find("run")).toMatchObject({
			status: "succeeded",
			exitCode: 0,
		});
		await runs.stop();
		if (how === "cancel") continue;
		// A real quit cuts the copy short. Here it ends, so take it away.
		const copy = join(host.root, "run", "checkpoints", "out-checkpoint-2");
		await until(() => existsSync(copy));
		rmSync(copy, { recursive: true });
		const next = host.open();
		await until(() => next.find("run")?.logTail.includes("Saved 1 checkpoint"));
		expect(await names(next, "run")).toEqual(["out-checkpoint-2"]);
		await next.stop();
	}
});

test("resume right after a restart waits for the newest checkpoint", async () => {
	using host = setup();
	const first = host.open();
	first.enqueue("project", spec("trainer"), "run");
	checkpoint(join(host.root, "run", "checkpoints", "step-50"), 50);
	checkpoint(join(host.repo, "out", "checkpoint-90"), 90);
	await first.stop();
	const environment = Promise.withResolvers<void>();
	const runs = host.open(environment.promise);
	const resumed = runs.launcher.resume("run");
	environment.resolve();
	expect((await resumed)?.spec.resume?.checkpoint).toBe("out-checkpoint-90");
	await runs.stop();
});

test("finds checkpoints in deep folders and beside its own", async () => {
	using host = setup();
	const runs = host.open();
	runs.enqueue("project", spec("run"), "run");
	checkpoint(
		join(host.repo, "outputs/2026-01-31/12-00-00/logs/version_0/checkpoint-5"),
		5,
	);
	checkpoint(join(host.root, "run", "checkpoints-best", "checkpoint-4"), 4);
	host.children[0]?.emit("close", 0);
	await until(() => runs.find("run")?.status === "succeeded");
	expect(await names(runs, "run")).toEqual([
		"outputs-2026-01-31-12-00-00-logs-version_0-checkpoint-5",
		"checkpoints-best-checkpoint-4",
	]);
	await runs.stop();
});
