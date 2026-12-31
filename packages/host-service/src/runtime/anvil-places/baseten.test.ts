import { Database } from "bun:sqlite";
import { afterEach, expect, test } from "bun:test";
import {
	mkdtempSync,
	readdirSync,
	readFileSync,
	unlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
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

const KEY = "bt_TESTKEY123";
const cleanups: (() => unknown)[] = [];
afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const instance = (id: string, gpu_type: string, gpu_count: number) => ({
	id,
	gpu_type,
	gpu_count,
	gpu_memory_limit_mib: 81_920,
});
const H100 = instance("h100", "H100", 1);

function fakeBaseten() {
	const state = {
		jobs: [] as {
			id: string;
			name: string;
			current_status: string;
			instance_type: typeof H100;
		}[],
		creates: [] as Record<string, never>[],
		stopped: [] as string[],
		/** The state of a new job. */
		first: "TRAINING_JOB_RUNNING",
		instance: H100,
		loseCreate: false,
		isTrainingOff: false,
		isSshOff: false,
		saved: [] as string[],
		billed: 0,
	};
	const project = { id: "proj1", name: "Anvil" };
	const server = Bun.serve({
		port: 0,
		async fetch(request) {
			const { pathname } = new URL(request.url);
			const path = `${request.method} ${pathname}`;
			if (request.headers.get("authorization") !== `Bearer ${KEY}`)
				return Response.json({ error: "Invalid key" }, { status: 401 });
			if (path === "GET /v1/instance_type_prices")
				return Response.json({
					instance_types: [
						{ instance_type: H100, price: 0.06 },
						{ instance_type: instance("h100x2", "H100", 2), price: 0.12 },
						{ instance_type: instance("t4", "T4", 1), price: 0.01 },
						{ instance_type: instance("cpu", "", 0), price: 0.001 },
					],
				});
			if (state.isTrainingOff)
				return Response.json(
					{ error: "You are not authorized for Baseten training." },
					{ status: 403 },
				);
			if (path === "GET /v1/training/capacity")
				return Response.json({
					gpu_capacities: [
						{ gpu_type: "H100", limit: 8, on_demand_quota: 2, usage_count: 1 },
					],
				});
			if (path === "GET /v1/training_projects")
				return Response.json({ training_projects: [project] });
			if (path === "POST /v1/training_projects")
				return Response.json({ training_project: project });
			if (path === "GET /v1/billing/usage_summary")
				return Response.json({
					training_usage: {
						breakdown: [
							{
								billable_resource: { id: "job1" },
								subtotal: `${state.billed}`,
							},
							{ billable_resource: { id: "other" }, subtotal: 99 },
						],
					},
				});
			const answer = (job: (typeof state.jobs)[number]) => ({
				...job,
				training_project_id: project.id,
			});
			if (path === "GET /v1/training_projects/proj1/jobs")
				return Response.json({ training_jobs: state.jobs.map(answer) });
			if (path === "POST /v1/training_projects/proj1/jobs") {
				const { training_job } = (await request.json()) as {
					training_job: { name: string };
				};
				state.creates.push(training_job as never);
				const job = {
					id: `job${state.creates.length}`,
					name: training_job.name,
					current_status: state.first,
					instance_type: state.instance,
				};
				state.jobs.push(job);
				return state.loseCreate
					? new Response("", { status: 502 })
					: Response.json({ training_job: answer(job) });
			}
			const [, id, action] = /\/jobs\/([^/]+)\/?(.*)$/.exec(pathname) ?? [];
			const job = state.jobs.find((entry) => entry.id === id);
			if (!job) return new Response("", { status: 404 });
			if (action === "ssh/sign")
				return state.isSshOff
					? Response.json({ error: "SSH is not enabled." }, { status: 403 })
					: Response.json({
							ssh_certificate: "ssh-ed25519-cert-v01@openssh.com AAAA test",
							jwt: "token",
							proxy_address: "proxy.test:443",
							ssh_cert_expires_at: new Date(Date.now() + 3e6).toISOString(),
							ssh_host_public_key: "ssh-ed25519 AAAAhost",
						});
			if (action === "stop") {
				job.current_status = "TRAINING_JOB_STOPPED";
				state.stopped.push(job.id);
			}
			if (action === "checkpoints")
				return Response.json({
					checkpoints: state.saved.map((checkpoint_name) => ({
						checkpoint_name,
						sync_status: "COMPLETE",
					})),
				});
			return Response.json({ training_job: answer(job) });
		},
	});
	cleanups.push(() => server.stop(true));
	return { state, url: `http://localhost:${server.port}` };
}

async function setup(script = "print('ok')") {
	const cloud = fakeBaseten();
	const machine = fakeMachine();
	const envFile = join(machine.home, "env");
	writeFileSync(envFile, "export FROM_JOB=yes");
	const project = await gitProject({ "train.py": script });
	const root = mkdtempSync(join(tmpdir(), "anvil-runs-"));
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	db.insert(schema.projects).values({ id: "project", repoPath: project }).run();
	const keys = new Map<string, string>();
	const hosts: AnvilRuns[] = [];
	const open = () => {
		const host = new AnvilRuns(
			db as unknown as HostDb,
			root,
			undefined,
			undefined,
			{
				freeDiskBytes: () => null,
				places: {
					ssh: { command: machine.command },
					timing: { pollMs: 20, maxBackoffMs: 50, graceSeconds: 1 },
					secrets: {
						get: async (name) => keys.get(name) ?? null,
						set: async (name, value) => void keys.set(name, value),
						delete: async (name) => void keys.delete(name),
					},
					baseten: {
						baseUrl: cloud.url,
						pollMs: 10,
						bootTimeoutMs: 300,
						envFile,
					},
				},
			},
		);
		hosts.push(host);
		return host;
	};
	const runs = open();
	cleanups.push(async () => {
		for (const host of hosts) {
			for (const run of host.list()) host.cancel(run.id);
			await waitFor(() =>
				host.list().every(({ status }) => status !== "canceling"),
			).catch(() => {});
			await host.stop();
		}
		sqlite.close();
		await machine.remove();
		for (const path of [root, project])
			await rm(path, { recursive: true, force: true });
	});
	const baseten = runs.places.clouds.baseten;
	const connect = async () => {
		await baseten.connect(KEY);
		runs.places.spending.setLimits({ maxUsdPerRun: 10, maxUsdPerMonth: 100 });
	};
	const launch = async () => {
		const run = await runs.launcher.launch(
			{ projectId: "project" },
			runSpecSchema.parse({
				version: 1,
				name: "Paid",
				command: "python3",
				args: ["train.py"],
				limits: { maxMinutes: 30 },
			}),
			{
				place: { kind: "provider", provider: "baseten", gpuType: "H100" },
				startedBy: "user",
			},
		);
		return run?.id ?? "";
	};
	const ended = (id: string) =>
		waitFor(() => runs.find(id)?.finishedAt !== null);
	return {
		...cloud,
		runs,
		open,
		baseten,
		connect,
		launch,
		ended,
		db,
		root,
		machine,
		envFile,
	};
}

test("trains in a job that ends by itself, and stops it afterwards", async () => {
	const { runs, state, connect, launch, ended, db, root } = await setup();
	await connect();
	const id = await launch();
	await ended(id);
	expect(runs.find(id)).toMatchObject({
		status: "succeeded",
		remoteId: "proj1/job1",
		usdPerHour: 3.6,
		logTail: "ok\n",
	});
	expect(state.stopped).toEqual(["job1"]);
	expect(state.creates).toEqual([
		expect.objectContaining({
			name: `anvil-run-${id}`,
			interactive_session: {
				trigger: "on_startup",
				session_provider: "ssh",
				timeout_minutes: 50,
			},
		}),
	]);
	expect(JSON.stringify(state.creates)).toContain("sleep 3000");
	expect(readFileSync(join(root, id, "remote/known_hosts"), "utf8")).toBe(
		`anvil-run-${id} ssh-ed25519 AAAAhost\n`,
	);
	expect(runs.places.spending.openCharges()).toEqual([]);
	const saved = JSON.stringify([
		db.select().from(schema.anvilTrainingRuns).all(),
		state.creates,
	]);
	expect(saved).not.toContain(KEY);
});

test("keeps the newest model of a finished run at Baseten", async () => {
	const { runs, state, connect, launch, ended, machine } =
		await setup(`import json, os, pathlib
for step in (10, 20):
    folder = pathlib.Path(os.environ["ANVIL_RUN_DIR"], "checkpoints", f"step-{step}")
    folder.mkdir(parents=True)
    (folder / "adapter_model.safetensors").write_text("weights")
    (folder / "adapter_config.json").write_text(json.dumps({"auto_mapping": {"base_model_class": "X"}}))
    os.utime(folder, (step, step))`);
	state.saved = ["checkpoint-20"];
	await connect();
	const id = await launch();
	await ended(id);
	expect(readdirSync(machine.saved)).toEqual(["checkpoint-20"]);
	expect(runs.find(id)?.logTail).toContain("saved the model as checkpoint-20");
	expect(state.stopped).toEqual(["job1"]);
});

test("waits for the variables of the job before it trains", async () => {
	const { runs, state, connect, launch, ended, envFile } = await setup(
		"import os; print(os.environ.get('FROM_JOB'))",
	);
	unlinkSync(envFile);
	await connect();
	const id = await launch();
	await waitFor(() => state.jobs.length === 1);
	await Bun.sleep(50);
	expect(runs.find(id)?.logTail).toBe("");
	writeFileSync(envFile, "export FROM_JOB=yes");
	await ended(id);
	expect(runs.find(id)?.logTail).toBe("yes\n");
});

test("says that Training Jobs is off and does not save the key", async () => {
	const { state, baseten, connect } = await setup();
	state.isTrainingOff = true;
	await expect(connect()).rejects.toThrow("Training Jobs is off");
	expect((await baseten.status()).connected).toBe(false);
});

test("stops the job at once when the account has no SSH access", async () => {
	const { runs, state, connect, launch, ended } = await setup();
	state.isSshOff = true;
	await connect();
	const id = await launch();
	await ended(id);
	expect(runs.find(id)?.status).toBe("failed");
	expect(runs.find(id)?.logTail).toContain("SSH is not enabled");
	expect(state.stopped).toEqual(["job1"]);
});

test("waits in the queue past the boot time, and pays from the start", async () => {
	const { runs, state, connect, launch, ended } = await setup();
	state.first = "TRAINING_JOB_PENDING";
	await connect();
	const id = await launch();
	await waitFor(() => state.jobs.length === 1);
	await Bun.sleep(350);
	const queued = runs.places.spending.find(id)?.startedAt ?? 0;
	expect(runs.find(id)?.finishedAt).toBeNull();
	for (const job of state.jobs) job.current_status = "TRAINING_JOB_RUNNING";
	await ended(id);
	expect(runs.find(id)?.status).toBe("succeeded");
	expect(runs.places.spending.find(id)?.startedAt).toBeGreaterThan(
		queued + 300,
	);
});

test("a job that waits in the queue costs nothing", async () => {
	const { runs, state, connect, launch, ended, db } = await setup();
	const { spending } = runs.places;
	state.first = "TRAINING_JOB_PENDING";
	await connect();
	const id = await launch();
	await waitFor(() => runs.find(id)?.remoteId);
	db.update(schema.anvilCharges)
		.set({ startedAt: Date.now() - 45 * 60_000 })
		.run();
	const usd = () => spending.costs().charges.map((charge) => charge.usd);
	expect(usd()).toEqual([0]);
	// The money stays reserved, because the job can start at any time.
	expect(spending.costs().reservedUsd).toBeCloseTo(3);
	runs.cancel(id);
	await ended(id);
	expect(state.stopped).toEqual(["job1"]);
	expect(usd()).toEqual([0]);
	expect(spending.openCharges()).toEqual([]);
});

test("a job that left the queue while Anvil was closed costs money since then", async () => {
	const { runs, open, state, connect, launch, envFile } = await setup(
		"import time\nprint('up', flush=True)\ntime.sleep(30)",
	);
	state.first = "TRAINING_JOB_PENDING";
	await connect();
	const id = await launch();
	await waitFor(() => runs.find(id)?.remoteId);
	await runs.stop();
	for (const job of state.jobs) job.current_status = "TRAINING_JOB_RUNNING";
	const startedAt = Date.now() - 10 * 60_000;
	utimesSync(envFile, startedAt / 1000, startedAt / 1000);

	const next = open();
	await waitFor(() => next.find(id)?.logTail.includes("up"));
	const charged = next.places.spending.find(id)?.startedAt ?? 0;
	expect(Math.abs(charged - startedAt)).toBeLessThan(2000);
});

test("reads from the job how long it is on, and not from the request", async () => {
	const { runs, state, connect, launch, ended, envFile } = await setup(
		"import time\nprint('up', flush=True)\ntime.sleep(30)",
	);
	const start = Date.now() / 1000 - 42 * 60;
	utimesSync(envFile, start, start);
	await connect();
	const id = await launch();
	await ended(id);
	expect(runs.find(id)?.logTail).toContain("turns itself off too soon");
	expect(state.stopped).toEqual(["job1"]);
});

test("refuses a job that costs more than the accepted price", async () => {
	const { runs, state, connect, launch, ended } = await setup();
	state.instance = instance("h100x2", "H100", 2);
	await connect();
	const id = await launch();
	await ended(id);
	expect(runs.find(id)?.logTail).toContain("more than the $3.6");
	expect(state.stopped).toEqual(["job1"]);
});

test("adopts the job of a request whose answer was lost", async () => {
	const { runs, state, connect, launch, ended } = await setup();
	state.loseCreate = true;
	await connect();
	const id = await launch();
	await ended(id);
	expect(runs.find(id)?.status).toBe("succeeded");
	expect(state.creates).toHaveLength(1);
	expect(state.stopped).toEqual(["job1"]);
});

test("offers only training GPUs, and reads the bill of its own job", async () => {
	const { runs, state, baseten, connect, launch, ended, db } = await setup();
	await connect();
	expect(await baseten.gpus()).toEqual([
		{
			gpuType: "H100",
			name: "H100",
			memoryGiB: 80,
			usdPerHour: 3.6,
			available: true,
		},
	]);
	expect(await baseten.usdPerHour("H100", 2)).toBeCloseTo(7.2);
	const id = await launch();
	await ended(id);
	db.update(schema.anvilCharges)
		.set({ finishedAt: Date.now() - 3 * 3_600_000 })
		.run();
	state.billed = 1.25;
	await runs.places.reconcile();
	expect(runs.places.spending.costs().charges).toMatchObject([
		{ provider: "baseten", usd: 1.25, confirmed: true },
	]);
});

test("the check of one provider leaves the charges of another open", async () => {
	const { runs, baseten } = await setup();
	runs.places.spending.open({
		runId: "11111111-1111-4111-8111-111111111111",
		runName: "Other",
		projectId: "project",
		provider: "runpod",
		gpuType: "RTX 4090",
		startedBy: "user",
		startedAt: Date.now() - 600_000,
		usdPerHour: 1,
		maxMinutes: 50,
	});
	runs.places.spending.rented("11111111-1111-4111-8111-111111111111", "pod1");
	await baseten.connect(KEY);
	await runs.places.reconcile();
	expect(runs.places.spending.openCharges()).toHaveLength(1);
	expect((await baseten.disconnect()).connected).toBe(false);
});
