import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { cancelWorkspaceRuns } from "../../src/runtime/anvil-runs/cancel-workspace-runs";
import { runArchivedWorkspaceCleanup } from "../../src/runtime/archived-workspace-cleanup";
import type { HostServiceContext } from "../../src/types";
import {
	createFeatureWorktreeScenario,
	type FeatureWorktreeScenario,
} from "../helpers/scenarios";

const DAY_MS = 24 * 60 * 60 * 1000;

let scenario: FeatureWorktreeScenario;

beforeEach(async () => {
	scenario = await createFeatureWorktreeScenario();
});

afterEach(() => scenario.dispose());

async function train(name: string) {
	const { trpc } = scenario.host;
	const run = await trpc.anvilRuns.launch.mutate({
		projectId: scenario.projectId,
		workspaceId: scenario.featureWorkspaceId,
		spec: { version: 1, name, command: "sleep", args: ["60"] },
	});
	if (!run) throw new Error("The run did not start");
	return run.id;
}

const statusOf = async (id: string) =>
	(await scenario.host.trpc.anvilRuns.get.query({ id }))?.status;

test("a delete names the runs of the workspace, cancels them and then removes the files", async () => {
	const { workspaceCleanup } = scenario.host.trpc;
	const workspaceId = scenario.featureWorkspaceId;
	const [training, waiting] = [await train("training"), await train("waiting")];

	const preview = await workspaceCleanup.inspect.query({ workspaceId });
	expect(preview).toMatchObject({ activeRuns: ["training", "waiting"] });

	const result = await workspaceCleanup.destroy.mutate({ workspaceId });
	expect(result.warnings).toContain("Canceled 2 training runs");
	expect(existsSync(scenario.worktreePath)).toBe(false);
	expect(await statusOf(training)).toBe("canceled");
	expect(await statusOf(waiting)).toBe("canceled");
});

test("an archived workspace keeps its files until its run ends", async () => {
	const { workspace, workspaceCleanup, anvilRuns } = scenario.host.trpc;
	const workspaceId = scenario.featureWorkspaceId;
	const id = await train("training");
	await workspace.archive.mutate({ workspaceId, source: "sidebar-menu" });

	expect(
		await workspaceCleanup.activeRuns.query({ workspaceIds: [workspaceId] }),
	).toEqual([{ id, name: "training", workspaceId, status: "running" }]);

	const deleted: string[] = [];
	const cleanUp = () =>
		runArchivedWorkspaceCleanup(
			{ db: scenario.host.db } as unknown as HostServiceContext,
			{
				now: Date.now() + 30 * DAY_MS,
				prepare: async () => true,
				destroy: async (_ctx, input) => {
					deleted.push(input.workspaceId);
					return undefined as never;
				},
			},
		);
	await cleanUp();
	expect(deleted).toEqual([]);

	await cancelWorkspaceRuns(
		scenario.host.db,
		{ cancel: (runId) => void anvilRuns.cancel.mutate({ id: runId }) },
		workspaceId,
	);
	expect(await statusOf(id)).toBe("canceled");
	await cleanUp();
	expect(deleted).toEqual([workspaceId]);
});
