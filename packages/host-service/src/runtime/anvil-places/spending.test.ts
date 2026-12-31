import { Database } from "bun:sqlite";
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import { appRouter } from "../../trpc/router/router";
import type { HostServiceContext } from "../../types";
import { AnvilRuns } from "../anvil-runs/anvil-runs";
import { gitProject, waitFor } from "./fake-ssh.test-helper";
import type { CloudProvider } from "./provider";

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
	for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** A provider whose machine never boots, so runs stay on. */
function fakeCloud() {
	const cloud = { price: 2, released: [] as string[] };
	const provider: CloudProvider = {
		usdPerHour: async (_gpu, count) => cloud.price * count,
		machine: ({ runId, onRented }) => ({
			rented: true,
			open: (signal) =>
				new Promise((_, reject) => {
					onRented(`pod-${runId}`);
					signal.addEventListener("abort", () => reject(new Error("abort")));
				}),
			gone: async () => null,
			release: async () => {
				cloud.released.push(runId);
				return null;
			},
		}),
	};
	return { cloud, provider };
}

const noKeychain = {
	get: async () => null,
	set: async () => {},
	delete: async () => {},
};

async function setup() {
	const project = await gitProject({ "train.py": "print(1)" });
	const root = mkdtempSync(join(tmpdir(), "anvil-runs-"));
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	db.insert(schema.projects).values({ id: "project", repoPath: project }).run();
	const { cloud, provider } = fakeCloud();
	const runs = new AnvilRuns(
		db as unknown as HostDb,
		root,
		undefined,
		undefined,
		{
			freeDiskBytes: () => null,
			places: { cloud: provider, secrets: noKeychain },
		},
	);
	cleanups.push(async () => {
		for (const run of runs.list()) runs.cancel(run.id);
		await waitFor(() =>
			runs.list().every(({ finishedAt }) => finishedAt !== null),
		).catch(() => {});
		await runs.stop();
		sqlite.close();
		for (const path of [root, project])
			await rm(path, { recursive: true, force: true });
	});
	const spec = runSpecSchema.parse({
		version: 1,
		name: "Paid",
		command: "python3",
		args: ["train.py"],
		limits: { maxMinutes: 40 },
	});
	const place = {
		kind: "provider",
		provider: "runpod",
		gpuType: "RTX 4090",
	} as const;
	const user = { place, startedBy: "user" } as const;
	return { runs, cloud, spec, place, user, spending: runs.places.spending };
}

// 40 minutes and 20 more to boot and copy, at $2 an hour.
const RUN_USD = 2;

test("nobody can spend before a person sets limits, and an agent never directly", async () => {
	const { runs, spec, user, place, spending } = await setup();
	await expect(
		runs.launcher.launch({ projectId: "project" }, spec, user),
	).rejects.toThrow("Paid runs are off");
	spending.setLimits({ maxUsdPerRun: 100, maxUsdPerMonth: 100 });
	await expect(
		runs.launcher.launch({ projectId: "project" }, spec, {
			place,
			startedBy: "agent",
		}),
	).rejects.toThrow("Propose the run");
	expect(runs.list()).toEqual([]);
});

test("two launches at once cannot both pass one budget", async () => {
	const { runs, spec, user, spending } = await setup();
	spending.setLimits({ maxUsdPerRun: 10, maxUsdPerMonth: RUN_USD * 1.5 });
	const results = await Promise.allSettled([
		runs.launcher.launch({ projectId: "project" }, spec, user),
		runs.launcher.launch({ projectId: "project" }, spec, user),
	]);
	expect(results.map(({ status }) => status).sort()).toEqual([
		"fulfilled",
		"rejected",
	]);
	expect(runs.list()).toHaveLength(1);
	expect(spending.costs().reservedUsd).toBeCloseTo(RUN_USD, 1);
});

test("a charge stays when the run is canceled and deleted", async () => {
	const { runs, cloud, spec, user, spending } = await setup();
	spending.setLimits({ maxUsdPerRun: 10, maxUsdPerMonth: 10 });
	const id =
		(await runs.launcher.launch({ projectId: "project" }, spec, user))?.id ??
		"";
	await waitFor(() => runs.find(id)?.remoteId);
	runs.cancel(id);
	await waitFor(() => runs.find(id)?.status === "canceled");
	expect(cloud.released).toEqual([id]);
	await runs.remove(id);
	expect(spending.costs()).toMatchObject({
		reservedUsd: 0,
		charges: [{ runId: id, startedBy: "user", confirmed: false }],
	});
});

test("an approved proposal pays the price the person saw, or less", async () => {
	const { runs, cloud, spec, place, spending } = await setup();
	spending.setLimits({ maxUsdPerRun: 10, maxUsdPerMonth: 10 });
	const priced = await runs.checks.price(spec, { place });
	const proposal = runs.proposals.add({ projectId: "project" }, priced.spec, {
		place,
		usdPerHour: priced.usdPerHour,
	});
	cloud.price = 3;
	await expect(runs.proposals.approve(proposal.id)).rejects.toThrow(
		"The price rose",
	);
	expect(runs.proposals.find(proposal.id)?.status).toBe("pending");
	cloud.price = 1;
	await runs.proposals.approve(proposal.id);
	expect(runs.find(proposal.id)).toMatchObject({
		startedBy: "agent",
		usdPerHour: 1,
		spec: { limits: { maxMinutes: 40 } },
	});
});

test("the API refuses a paid start that comes from an agent's terminal", async () => {
	const { runs, spec, place, spending } = await setup();
	const api = appRouter.createCaller({
		isAuthenticated: true,
		isLocalCaller: true,
		runtime: { anvilRuns: runs },
		terminalAgentStore: { getChatOrTerminalAgent: () => undefined },
	} as unknown as HostServiceContext);
	await api.anvilPlaces.setSpendingLimits({
		maxUsdPerRun: 10,
		maxUsdPerMonth: 10,
	});
	const request = { projectId: "project", spec, place };

	await expect(
		api.anvilRuns.launch({ ...request, terminalId: "terminal" }),
	).rejects.toThrow("Propose the run");
	const proposal = await api.anvilRuns.propose({
		...request,
		terminalId: "terminal",
	});
	expect(proposal).toMatchObject({ usdPerHour: 2, status: "pending" });
	expect(spending.costs().reservedUsd).toBe(0);
	const run = await api.anvilRuns.launch(request);
	expect(run).toMatchObject({ startedBy: "user", usdPerHour: 2 });
});

test("an approved fine-tune keeps its recipe, so its machine gets the packages", async () => {
	const { runs, place, spending } = await setup();
	spending.setLimits({ maxUsdPerRun: 10, maxUsdPerMonth: 10 });
	const api = appRouter.createCaller({
		isAuthenticated: true,
		isLocalCaller: true,
		runtime: { anvilRuns: runs },
		terminalAgentStore: { getChatOrTerminalAgent: () => undefined },
	} as unknown as HostServiceContext);
	const { id } = await api.anvilRuns.proposeGuided({
		projectId: "project",
		place,
		maxMinutes: 40,
		run: {
			recipe: "lora",
			name: "Fine-tune",
			model: "org/model",
			dataset: "org/data",
		},
	});
	await runs.proposals.approve(id);
	expect(runs.find(id)?.configuration).toMatchObject({
		recipe: "lora",
		model: "org/model",
	});
});
