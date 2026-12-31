import { Database } from "bun:sqlite";
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { AnvilRuns } from "../anvil-runs/anvil-runs";
import { fakeMachine, gitProject, waitFor } from "./fake-ssh.test-helper";
import { RemoteRun } from "./remote-run";
import { sshShell } from "./shell";

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function isAlive(pid: number) {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
}

const train = `
import json, os, pathlib, signal, sys, time
out = pathlib.Path(os.environ["ANVIL_RUN_DIR"])
(out / "checkpoints").mkdir(exist_ok=True)
home = pathlib.Path(os.environ["HOME"])

def save(*_):
    (out / "checkpoints" / "last.txt").write_text("saved")
    sys.exit(0)

signal.signal(signal.SIGTERM, save)
print("data", open("data.csv").read().strip())
print("secret", os.environ.get("ANVIL_TEST_SECRET"), "gpus", os.environ.get("CUDA_VISIBLE_DEVICES"))
(out / "metrics.jsonl").write_text(json.dumps({"step": 1, "loss": 0.5}) + "\\n")
print("started", flush=True)
while not (home / "go").exists():
    time.sleep(0.02)
trainer = pathlib.Path("trainer/checkpoint-2")
trainer.mkdir(parents=True)
(trainer / "config.json").write_text("{}")
(trainer / "model.safetensors").write_text("weights")
(trainer / "global_step2").mkdir()
(trainer / "global_step2" / "optim.pt").write_text("state")
(out / "metrics.json").write_text(json.dumps({"loss": 0.25}))
save()
`;

async function setup() {
	const machine = fakeMachine();
	const project = await gitProject({
		"train.py": train,
		".gitignore": "data.csv\n",
	});
	writeFileSync(join(project, "data.csv"), "1,2,3\n");
	const root = mkdtempSync(join(tmpdir(), "anvil-runs-"));
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	db.insert(schema.projects).values({ id: "project", repoPath: project }).run();
	const hosts: AnvilRuns[] = [];
	const disk = { free: null as number | null };
	const open = () => {
		const runs = new AnvilRuns(
			db as unknown as HostDb,
			root,
			undefined,
			undefined,
			{
				freeDiskBytes: () => disk.free,
				watchdogMs: 20,
				places: {
					ssh: { command: machine.command },
					timing: { pollMs: 20, maxBackoffMs: 50, graceSeconds: 1 },
				},
			},
		);
		hosts.push(runs);
		return runs;
	};
	cleanups.push(async () => {
		sqlite.close();
		await machine.remove();
		for (const path of [root, project])
			await rm(path, { recursive: true, force: true });
	});
	const runs = open();
	const { id: machineId } = await runs.places.machines.add({
		name: "Box",
		target: "box",
		interpreter: "python3",
	});
	cleanups.push(async () => {
		for (const host of hosts) {
			for (const run of host.list()) host.cancel(run.id);
			writeFileSync(join(machine.home, "go"), "");
			await waitFor(() =>
				host.list().every((run) => host.find(run.id)?.status !== "canceling"),
			).catch(() => {});
			await host.stop();
		}
	});
	const spec = runSpecSchema.parse({
		version: 1,
		name: "Remote",
		command: "python3",
		args: ["-u", "train.py"],
		data: ["data.csv"],
	});
	const launch = (on = runs, workspaceId?: string) =>
		on.launcher.launch({ projectId: "project", workspaceId }, spec, {
			place: { kind: "ssh", machineId },
		});
	const go = () => writeFileSync(join(machine.home, "go"), "");
	const output = (id: string, name: string) => join(root, id, name);
	return {
		machine,
		open,
		runs,
		launch,
		go,
		output,
		machineId,
		disk,
		db,
		project,
	};
}

test("a run survives a host restart and brings its results back", async () => {
	const { machine, runs, open, launch, go, output } = await setup();
	process.env.ANVIL_TEST_SECRET = "from-this-computer";
	cleanups.push(() => delete process.env.ANVIL_TEST_SECRET);
	const run = await launch();
	const id = run?.id ?? "";
	await waitFor(() => runs.find(id)?.logTail.includes("started"));
	await runs.stop();
	expect(runs.find(id)?.status).toBe("running");

	const next = open();
	expect(next.find(id)?.status).toBe("running");
	go();
	await waitFor(() => next.find(id)?.status !== "running");
	const ended = next.find(id);
	expect(ended?.logTail).toContain("data 1,2,3\nsecret None gpus None");
	expect(ended?.logTail.match(/started/g)).toHaveLength(1);
	expect(ended?.status).toBe("succeeded");
	expect(ended?.provenance?.environment?.python).toStartWith("3.");
	// This computer did not train it.
	expect(ended?.provenance?.machine).toBeUndefined();
	expect(readFileSync(output(id, "checkpoints/last.txt"), "utf8")).toBe(
		"saved",
	);
	expect(
		existsSync(
			output(id, "checkpoints/trainer-checkpoint-2/model.safetensors"),
		),
	).toBe(true);
	expect(
		existsSync(
			output(id, "checkpoints/trainer-checkpoint-2/global_step2/optim.pt"),
		),
	).toBe(true);
	expect((await next.outputs.progress(id)).samples).toHaveLength(1);
	expect(await next.outputs.listWithMetrics()).toMatchObject([
		{ metrics: { loss: 0.25 } },
	]);
	expect(existsSync(join(machine.home, ".anvil/remote-runs", id))).toBe(true);
});

test("results wait on the machine until this computer has room", async () => {
	const { runs, launch, go, output, disk } = await setup();
	const id = (await launch())?.id ?? "";
	await waitFor(() => runs.find(id)?.logTail.includes("started"));
	disk.free = 1024;
	go();
	await waitFor(() => runs.find(id)?.logTail.includes("Free some space"));
	expect(runs.find(id)?.status).toBe("running");
	disk.free = null;
	await waitFor(() => runs.find(id)?.status === "succeeded");
	expect(readFileSync(output(id, "checkpoints/last.txt"), "utf8")).toBe(
		"saved",
	);
});

test("a run goes on when its workspace is deleted and the host restarts", async () => {
	const { runs, open, launch, go, db, project } = await setup();
	db.insert(schema.workspaces)
		.values({
			id: "workspace",
			projectId: "project",
			worktreePath: project,
			branch: "main",
		})
		.run();
	const id = (await launch(runs, "workspace"))?.id ?? "";
	await waitFor(() => runs.find(id)?.logTail.includes("started"));
	await runs.stop();
	db.delete(schema.workspaces).run();

	const next = open();
	expect(next.find(id)?.status).toBe("running");
	go();
	await waitFor(() => next.find(id)?.status === "succeeded");
});

test("lost contact is not a failure, and a cancel still saves", async () => {
	const { machine, runs, launch, output } = await setup();
	const id = (await launch())?.id ?? "";
	await waitFor(() => runs.find(id)?.logTail.includes("started"));
	machine.disconnect();
	await waitFor(() => runs.find(id)?.contactLostAt);
	expect(runs.find(id)?.status).toBe("running");
	await machine.reconnect();
	await waitFor(() => runs.find(id)?.contactLostAt === null);
	runs.cancel(id);
	await waitFor(() => runs.find(id)?.status !== "canceling");
	expect(runs.find(id)?.status).toBe("canceled");
	expect(readFileSync(output(id, "checkpoints/last.txt"), "utf8")).toBe(
		"saved",
	);
});

test("a second cancel gives up on a machine, and deleting the run stops it there", async () => {
	const { machine, runs, launch } = await setup();
	const id = (await launch())?.id ?? "";
	await waitFor(() => runs.find(id)?.logTail.includes("started"));
	const pid = Number(
		readFileSync(join(machine.home, ".anvil/remote-runs", id, "pid"), "utf8"),
	);
	machine.disconnect();
	await waitFor(() => runs.find(id)?.contactLostAt);
	runs.cancel(id);
	expect(runs.find(id)?.status).toBe("canceling");
	runs.cancel(id);
	await waitFor(() => runs.find(id)?.status === "canceled");
	expect(runs.find(id)?.logTail).toContain("can still run there");
	expect(isAlive(pid)).toBe(true);
	await machine.reconnect();
	await runs.remove(id);
	await waitFor(() => !isAlive(pid));
});

test("a machine takes one run at a time and leaves this computer free", async () => {
	const { runs, launch, go, machineId } = await setup();
	const first = (await launch())?.id ?? "";
	const second = (await launch())?.id ?? "";
	expect(runs.find(first)?.status).toBe("running");
	expect(runs.find(second)?.status).toBe("queued");
	expect(runs.hasLocalActive()).toBe(false);
	expect(() => runs.places.machines.remove(machineId)).toThrow("Cancel it");
	go();
	await waitFor(() => runs.find(second)?.status === "succeeded");
	runs.places.machines.remove(machineId);
	expect(runs.places.machines.list()).toEqual([]);
});

test("the machine enforces the time limit by itself", async () => {
	const machine = fakeMachine();
	const root = mkdtempSync(join(tmpdir(), "anvil-runs-"));
	cleanups.push(async () => {
		await machine.remove();
		await rm(root, { recursive: true, force: true });
	});
	let limited = false;
	const run = new RemoteRun({
		id: "run",
		outputDir: root,
		machine: {
			rented: false,
			open: async () => ({
				shell: sshShell("box", { command: machine.command }),
				python: "python3",
			}),
			gone: async () => null,
			release: async () => null,
		},
		job: async () => ({
			command: ["sleep", "30"],
			env: {},
			setup: [],
			maxSeconds: 0.2,
			uploads: [],
		}),
		hooks: {
			onContact: () => {},
			onStarted: () => {},
			onElapsed: () => {},
			onActivity: () => {},
			onTimeLimit: () => {
				limited = true;
			},
			onEnvironment: () => {},
		},
		timing: { pollMs: 20, maxBackoffMs: 50, graceSeconds: 1 },
		freeDiskBytes: () => null,
	});
	run.stdout.resume();
	run.stderr.resume();
	const code = await new Promise((resolve) => run.once("close", resolve));
	expect(code).toBe(128 + 15);
	expect(limited).toBe(true);
});
