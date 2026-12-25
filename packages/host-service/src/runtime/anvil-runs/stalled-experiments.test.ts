import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { ExperimentWatch, stalledText } from "./stalled-experiments";

const MINUTE = 60_000;
const agent: TerminalAgentBinding = {
	terminalId: "terminal",
	workspaceId: "workspace",
	agentId: "claude",
	startedAt: 0,
	lastEventAt: 0,
	lastEventType: "Stop",
};

function setup() {
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	db.insert(schema.anvilExperiments)
		.values({
			id: "experiment",
			projectId: "project",
			goal: "Lower loss",
			metric: "loss",
			direction: "min",
			maxRuns: 5,
			maxMinutes: 60,
			status: "active",
			createdAt: 0,
		})
		.run();
	const state: { agent?: TerminalAgentBinding } = { agent };
	const sent: string[] = [];
	const open = () => {
		const watch = new ExperimentWatch(db as unknown as HostDb, {
			getAgent: () => state.agent,
			send: (_, text) => sent.push(text),
		});
		watch.stop();
		return watch;
	};
	return {
		db,
		state,
		sent,
		open,
		addRun: (status: "running" | "succeeded", finishedAt: number | null) =>
			db
				.insert(schema.anvilTrainingRuns)
				.values({
					id: `run-${finishedAt}`,
					projectId: "project",
					experimentId: "experiment",
					spec: runSpecSchema.parse({ version: 1, name: "r", command: "true" }),
					status,
					createdAt: 0,
					startedAt: 0,
					finishedAt,
					notify: agent,
				})
				.run(),
		[Symbol.dispose]: () => sqlite.close(),
	};
}

test("asks an idle agent once, then tells the user, also after a restart", () => {
	using host = setup();
	host.addRun("succeeded", 0);
	const watch = host.open();
	watch.check(29 * MINUTE);
	expect(host.sent).toEqual([]);
	watch.check(30 * MINUTE);
	expect(host.sent).toHaveLength(1);
	expect(watch.stalledAt("experiment")).toBeNull();

	const after = host.open();
	after.check(59 * MINUTE);
	expect(after.stalledAt("experiment")).toBeNull();
	after.check(60 * MINUTE);
	expect(after.stalledAt("experiment")).toBe(0);
	expect(host.sent).toHaveLength(1);

	// The next run ends the stall, and a new one gets its own question.
	host.addRun("succeeded", 70 * MINUTE);
	after.check(71 * MINUTE);
	expect(after.stalledAt("experiment")).toBeNull();
	after.check(100 * MINUTE);
	expect(host.sent).toHaveLength(2);
});

test("leaves an experiment alone while something still happens", () => {
	const check = (change: (host: ReturnType<typeof setup>) => void) => {
		using host = setup();
		host.addRun("succeeded", 0);
		change(host);
		const watch = host.open();
		watch.check(60 * MINUTE);
		return [host.sent.length, watch.stalledAt("experiment")];
	};
	expect(check((host) => host.addRun("running", null))).toEqual([0, null]);
	expect(
		check((host) => {
			host.state.agent = { ...agent, lastEventType: "Start" };
		}),
	).toEqual([0, null]);
	expect(
		check((host) =>
			host.db
				.insert(schema.anvilRunProposals)
				.values({
					id: "proposal",
					projectId: "project",
					experimentId: "experiment",
					spec: runSpecSchema.parse({ version: 1, name: "p", command: "true" }),
					createdAt: 0,
					status: "pending",
				})
				.run(),
		),
	).toEqual([0, null]);
	expect(
		check((host) =>
			host.db
				.insert(schema.anvilAgentMessages)
				.values({ recipient: agent, text: "The run ended", createdAt: 0 })
				.run(),
		),
	).toEqual([0, null]);
});

test("tells the user at once when no agent can continue", () => {
	const stalledAt = (
		next: TerminalAgentBinding | undefined,
		now = 60 * MINUTE,
	) => {
		using host = setup();
		host.addRun("succeeded", 5);
		host.state.agent = next;
		const watch = host.open();
		watch.check(now);
		expect(host.sent).toEqual([]);
		return watch.stalledAt("experiment");
	};
	expect(stalledAt(undefined)).toBe(5);
	expect(stalledAt({ ...agent, lastEventType: "PermissionRequest" })).toBe(5);
	expect(stalledAt(agent, 48 * 60 * MINUTE)).toBe(5);
});

test("asks for a conclusion when the budget is used", () => {
	const experiment = { id: "id", goal: "Lower loss" };
	expect(stalledText(experiment, { runsLeft: 2, msLeft: 90_000 })).toContain(
		"2 runs and 1 minutes left",
	);
	expect(stalledText(experiment, { runsLeft: 0, msLeft: 90_000 })).toContain(
		"Its budget is used",
	);
});
