import { Database } from "bun:sqlite";
import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runAlertSchema, runSpecSchema } from "@anvil/core";
import { runMigrations } from "@superset/shared/sqlite-migrations";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { HostDb } from "../../db";
import * as schema from "../../db/schema";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import { type AlertState, findAlert, RunAlerts } from "./run-alerts";

const MINUTE = 60_000;
const root = mkdtempSync(join(tmpdir(), "anvil-alerts-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const agent: TerminalAgentBinding = {
	terminalId: "terminal",
	workspaceId: "workspace",
	agentId: "claude",
	startedAt: 0,
	lastEventAt: 0,
	lastEventType: "Stop",
};
const table = schema.anvilTrainingRuns;

function setup(name: string) {
	const sqlite = new Database(":memory:");
	const db = drizzle(sqlite, { schema });
	runMigrations(db, resolve(import.meta.dir, "../../../drizzle"));
	const outputRoot = join(root, name);
	mkdirSync(join(outputRoot, "run"), { recursive: true });
	db.insert(table)
		.values({
			id: "run",
			projectId: "project",
			spec: runSpecSchema.parse({ version: 1, name: "Run", command: "true" }),
			status: "running",
			createdAt: 0,
			startedAt: Date.now(),
			notify: agent,
		})
		.run();
	const sent: { recipient: TerminalAgentBinding; text: string }[] = [];
	const alerts = new RunAlerts(db as unknown as HostDb, {
		outputRoot,
		limits: () => ({ maxRunMinutes: 60 }),
		send: (recipient, text) => sent.push({ recipient, text }),
	});
	alerts.stop();
	return {
		db,
		alerts,
		sent,
		notify: () => db.select().from(table).get()?.notify,
		write: (...rows: Record<string, number>[]) =>
			writeFileSync(
				join(outputRoot, "run", "metrics.jsonl"),
				rows.map((row) => `${JSON.stringify(row)}\n`).join(""),
			),
		[Symbol.dispose]: () => sqlite.close(),
	};
}

test("each condition is met at its own value, with the newest metric", () => {
	const state: AlertState = {
		samples: [
			{ step: 10, values: { loss: 9, eval_loss: 3 } },
			{ step: 20, values: { loss: 2 } },
		],
		quietMs: 5 * MINUTE,
		activeMs: 48 * MINUTE,
		maxMs: 60 * MINUTE,
	};
	expect(findAlert({ step: 20 }, state)).toBe("reached step 20");
	expect(findAlert({ step: 21 }, state)).toBeNull();
	expect(findAlert({ metric: "loss", above: 5 }, state)).toBeNull();
	expect(findAlert({ metric: "loss", below: 2 }, state)).toBe(
		'has "loss" at 2',
	);
	expect(findAlert({ metric: "eval_loss", above: 3 }, state)).toBe(
		'has "eval_loss" at 3',
	);
	expect(findAlert({ quietMinutes: 5 }, state)).toBe(
		"wrote no new metrics for 5 minutes",
	);
	expect(findAlert({ quietMinutes: 6 }, state)).toBeNull();
	expect(findAlert({ timePercent: 80 }, state)).toBe(
		"used 80% of its time limit",
	);
	expect(findAlert({ timePercent: 81 }, state)).toBeNull();
});

test("an alert needs a condition, and a metric needs a value", () => {
	expect(runAlertSchema.safeParse({}).success).toBe(false);
	expect(runAlertSchema.safeParse({ metric: "loss" }).success).toBe(false);
	expect(runAlertSchema.safeParse({ below: 1 }).success).toBe(false);
	expect(runAlertSchema.safeParse({ metric: "loss", below: 0 }).success).toBe(
		true,
	);
});

test("sends one message, and keeps the message at the end of the run", async () => {
	using host = setup("once");
	await host.alerts.set("run", agent, { metric: "loss", above: 5 });
	host.write({ step: 1, loss: 4 });
	await host.alerts.check();
	expect(host.sent).toEqual([]);
	host.write({ step: 1, loss: 4 }, { step: 2, loss: 6 });
	await host.alerts.check();
	await host.alerts.check();
	expect(host.sent).toEqual([
		{
			recipient: agent,
			text: expect.stringContaining('"Run" (run) has "loss" at 6'),
		},
	]);
	expect(host.notify()).toEqual(agent);
});

test("counts quiet time from the start until the first metric", async () => {
	using host = setup("quiet");
	await host.alerts.set("run", agent, { quietMinutes: 30 });
	await host.alerts.check(Date.now() + 29 * MINUTE);
	expect(host.sent).toEqual([]);
	await host.alerts.check(Date.now() + 31 * MINUTE);
	expect(host.sent).toHaveLength(1);
});

test("refuses an alert that can never come", async () => {
	using host = setup("refuse");
	host.write({ step: 1, loss: 4 });
	await expect(
		host.alerts.set("run", agent, { metric: "los", below: 1 }),
	).rejects.toThrow("It writes: loss.");
	await expect(
		host.alerts.set("run", { ...agent, terminalId: "other" }, { step: 5 }),
	).rejects.toThrow("Another agent");
	host.db
		.update(table)
		.set({ status: "succeeded" })
		.where(eq(table.id, "run"))
		.run();
	await expect(host.alerts.set("run", agent, { step: 5 })).rejects.toThrow(
		"This run has ended",
	);
});
