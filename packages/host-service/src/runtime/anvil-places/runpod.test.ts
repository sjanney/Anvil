import { Database } from "bun:sqlite";
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
import { systemSecrets } from "./secrets";

const KEY = "rpa_TESTKEY123";
const ROTATED_KEY = "rpa_ROTATED123";
const OTHER_ACCOUNT_KEY = "rpa_OTHER123";
const cleanups: (() => unknown)[] = [];
afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

interface FakePod {
	id: string;
	name: string;
	status: string;
	cost: number;
	ssh: { direct: { host: string; port: number } } | null;
}

function fakeRunpod() {
	const state = {
		pods: new Map<string, FakePod>(),
		creates: [] as Record<string, unknown>[],
		terminated: [] as string[],
		/** The pod is made, but the answer to the request is lost. */
		loseCreate: false,
		listFails: false,
		/** The list fails from the moment a pod exists. */
		loseList: false,
		neverReady: false,
	};
	const server = Bun.serve({
		port: 0,
		async fetch(request) {
			const { pathname } = new URL(request.url);
			const key = request.headers.get("authorization")?.slice("Bearer ".length);
			if (key === OTHER_ACCOUNT_KEY && pathname.startsWith("/v2/pods"))
				return pathname === "/v2/pods"
					? Response.json({ pods: [] })
					: new Response("", { status: 404 });
			if (![KEY, ROTATED_KEY, OTHER_ACCOUNT_KEY].includes(key ?? ""))
				return new Response("no", { status: 401 });
			if (pathname === "/v2/catalog/gpus")
				return Response.json({
					gpus: [
						{
							id: "RTX 4090",
							name: "RTX 4090",
							manufacturer: "NVIDIA",
							memory: 24,
							secure: true,
							price: { secure: 1 },
							availability: "HIGH",
						},
					],
				});
			if (pathname === "/v2/pods" && request.method === "GET")
				return state.listFails
					? new Response("", { status: 500 })
					: Response.json({ pods: [...state.pods.values()] });
			if (pathname === "/v2/pods") {
				const body = (await request.json()) as { name: string };
				state.creates.push(body);
				const id = `pod${state.creates.length}`;
				const pod: FakePod = {
					id,
					name: body.name,
					status: state.neverReady ? "PROVISIONING" : "RUNNING",
					cost: 1,
					ssh: { direct: { host: "pod.test", port: 40022 } },
				};
				state.pods.set(id, pod);
				if (state.loseList) state.listFails = true;
				return state.loseCreate
					? new Response("", { status: 500 })
					: Response.json(pod, { status: 201 });
			}
			const id = pathname.split("/").at(-1) ?? "";
			const pod = state.pods.get(id);
			if (!pod) return new Response("", { status: 404 });
			if (request.method === "GET") return Response.json(pod);
			state.pods.delete(id);
			state.terminated.push(id);
			return new Response(null, { status: 204 });
		},
	});
	cleanups.push(() => server.stop(true));
	return { state, url: `http://localhost:${server.port}` };
}

async function setup(script: string) {
	const cloud = fakeRunpod();
	const machine = fakeMachine();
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
					runpod: { baseUrl: cloud.url, pollMs: 10, bootTimeoutMs: 200 },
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
	await runs.places.clouds.runpod.connect(KEY);
	runs.places.spending.setLimits({ maxUsdPerRun: 10, maxUsdPerMonth: 100 });
	const launch = async (data?: string[]) => {
		const run = await runs.launcher.launch(
			{ projectId: "project" },
			runSpecSchema.parse({
				version: 1,
				name: "Paid",
				command: "python3",
				args: ["train.py"],
				data,
				limits: { maxMinutes: 30 },
			}),
			{
				place: { kind: "provider", provider: "runpod", gpuType: "RTX 4090" },
				startedBy: "user",
			},
		);
		return run?.id ?? "";
	};
	const ended = (id: string) =>
		waitFor(() => runs.find(id)?.finishedAt !== null);
	return { ...cloud, runs, open, launch, ended, db, root, machine, project };
}

test("rents a pod that stops by itself, trains on it and terminates it", async () => {
	const { runs, state, launch, ended, db, root } = await setup("print('ok')");
	const id = await launch();
	await ended(id);
	expect(runs.find(id)).toMatchObject({
		status: "succeeded",
		remoteId: "pod1",
		logTail: "ok\n",
	});
	expect(state.terminated).toEqual(["pod1"]);
	expect(state.creates).toEqual([
		expect.objectContaining({
			name: `anvil-run-${id}`,
			restarts: { policy: "NEVER", terminateOnExit: true },
			stopAt: expect.any(String),
			env: expect.objectContaining({ ANVIL_LIFETIME_SECONDS: "3000" }),
		}),
	]);
	expect(
		readFileSync(join(root, id, "remote/known_hosts"), "utf8"),
	).toStartWith("[pod.test]:40022 ssh-ed25519 ");
	expect(runs.places.spending.costs().charges).toMatchObject([
		{ runId: id, finishedAt: expect.any(Number) },
	]);
	const saved = JSON.stringify([
		db.select().from(schema.anvilTrainingRuns).all(),
		db.select().from(schema.anvilCharges).all(),
		state.creates,
	]);
	expect(saved).not.toContain(KEY);
});

test("a host restart goes on with the same pod", async () => {
	const { runs, open, state, launch, machine } = await setup(
		"import os, time\nprint('up', flush=True)\nwhile not os.path.exists(os.path.expanduser('~/go')): time.sleep(0.02)",
	);
	const id = await launch();
	await waitFor(() => runs.find(id)?.logTail.includes("up"));
	await runs.stop();
	expect(state.terminated).toEqual([]);

	const next = open();
	writeFileSync(join(machine.home, "go"), "");
	await waitFor(() => next.find(id)?.status === "succeeded");
	expect(state.creates).toHaveLength(1);
	expect(state.terminated).toEqual(["pod1"]);
});

/** Anvil was closed after it rented the pod, and comes back this much later. */
async function reopenLater(minutes: number) {
	const cloud = await setup(
		"import time\nprint('up', flush=True)\ntime.sleep(30)",
	);
	const { runs, open, launch, root, machine } = cloud;
	machine.disconnect();
	const id = await launch();
	await waitFor(() => runs.find(id)?.remoteId);
	await runs.stop();
	writeFileSync(
		join(root, id, "remote/rental.json"),
		JSON.stringify({ requestedAt: Date.now() - minutes * 60_000 }),
	);
	await machine.reconnect();
	const next = open();
	return { state: cloud.state, run: () => next.find(id) };
}

// The pod lives for 50 minutes, and the run may take 30.
test("training gets only the time that its pod has left", async () => {
	const { run } = await reopenLater(25);
	await waitFor(() => run()?.logTail.includes("up"));
	// 5 minutes are for the results.
	expect(run()?.logTail).toContain("this run has 19 minutes");
});

test("a pod that is almost over is terminated, and does not train", async () => {
	const { state, run } = await reopenLater(42);
	await waitFor(() => run()?.finishedAt);
	expect(run()?.status).toBe("failed");
	expect(run()?.logTail).toContain("turns itself off too soon");
	expect(state.terminated).toEqual(["pod1"]);
});

test("a run whose data is gone fails before it rents a pod", async () => {
	const { runs, state, launch, ended, project } = await setup("print('ok')");
	writeFileSync(join(project, "data.csv"), "1");
	const id = await launch(["data.csv"]);
	await ended(id);
	expect(runs.find(id)?.status).toBe("succeeded");

	const missing = await launch(["other.csv"]);
	await ended(missing);
	expect(runs.find(missing)?.logTail).toContain("does not exist: other.csv");
	expect(state.creates).toHaveLength(1);
	expect(runs.places.spending.openCharges()).toEqual([]);
	expect(runs.places.spending.find(missing)).toBeUndefined();
});

test("a key of another account is refused while a pod is on", async () => {
	const { runs, state, launch, ended } = await setup(
		"import time\nprint('up', flush=True)\ntime.sleep(30)",
	);
	const { runpod } = runs.places.clouds;
	const id = await launch();
	await waitFor(() => runs.find(id)?.logTail.includes("up"));
	await expect(runpod.connect(OTHER_ACCOUNT_KEY)).rejects.toThrow(
		"cannot see the machine",
	);
	await runpod.connect(ROTATED_KEY);
	runs.cancel(id);
	await ended(id);
	expect(state.terminated).toEqual(["pod1"]);
	expect((await runpod.connect(OTHER_ACCOUNT_KEY)).connected).toBe(true);
});

test("terminates the pod of a failed run and of a canceled run", async () => {
	const failed = await setup("raise SystemExit(3)");
	const first = await failed.launch();
	await failed.ended(first);
	expect(failed.runs.find(first)).toMatchObject({
		status: "failed",
		exitCode: 3,
	});
	expect(failed.state.pods.size).toBe(0);

	const canceled = await setup(
		"import time\nprint('up', flush=True)\ntime.sleep(30)",
	);
	const second = await canceled.launch();
	await waitFor(() => canceled.runs.find(second)?.logTail.includes("up"));
	canceled.runs.cancel(second);
	await canceled.ended(second);
	expect(canceled.runs.find(second)?.status).toBe("canceled");
	expect(canceled.state.pods.size).toBe(0);
});

test("terminates a pod that never becomes ready", async () => {
	const { runs, state, launch, ended } = await setup("print('ok')");
	state.neverReady = true;
	const id = await launch();
	await ended(id);
	expect(runs.find(id)?.logTail).toContain("not ready in time");
	expect(state.terminated).toEqual(["pod1"]);
});

test("adopts the pod of a request whose answer was lost", async () => {
	const { runs, state, launch, ended } = await setup("print('ok')");
	state.loseCreate = true;
	const id = await launch();
	await ended(id);
	expect(runs.find(id)?.status).toBe("succeeded");
	expect(state.creates).toHaveLength(1);
	expect(state.pods.size).toBe(0);
});

test("later terminates a pod that it could not see, and no pod of others", async () => {
	const { runs, state, launch, ended } = await setup("print('ok')");
	state.pods.set("other", {
		id: "other",
		name: "anvil-run-of-another-computer",
		status: "RUNNING",
		cost: 1,
		ssh: null,
	});
	state.loseCreate = true;
	state.loseList = true;
	const id = await launch();
	await ended(id);
	expect(runs.find(id)?.status).toBe("failed");
	expect(state.pods.has("pod1")).toBe(true);
	expect(runs.places.spending.openCharges()).toHaveLength(1);
	await expect(runs.places.clouds.runpod.disconnect()).rejects.toThrow(
		"paid run",
	);

	state.listFails = false;
	await runs.places.reconcile();
	expect([...state.pods.keys()]).toEqual(["other"]);
});

test("the key reaches the keychain through stdin, not through arguments", async () => {
	const calls: { args: string[]; input?: string }[] = [];
	const secrets = systemSecrets({
		platform: "darwin",
		command: async (_command, args, input) => {
			calls.push({ args, input });
			return { code: 0, stdout: `${KEY}\n`, stderr: "" };
		},
	});
	await secrets.set("runpod", KEY);
	expect(calls[0]?.input).toContain(KEY);
	expect(JSON.stringify(calls.map(({ args }) => args))).not.toContain(KEY);
	await expect(secrets.set("runpod", 'a" -x "b')).rejects.toThrow();
	await expect(
		systemSecrets({ platform: "win32" }).set("runpod", KEY),
	).rejects.toThrow("only in the system keychain");
});
