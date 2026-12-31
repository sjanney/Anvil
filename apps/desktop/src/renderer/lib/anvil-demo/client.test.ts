import { afterEach, expect, test } from "bun:test";
import { anvilDemoClient } from "./client";
import { demoRunId } from "./fixtures";
import { useAnvilDemoStore } from "./store";

afterEach(() => useAnvilDemoStore.getState().disable());

const runs = () => anvilDemoClient.anvilRuns.list.query();

test("Run again, New seed and Resume queue a new demo run", async () => {
	useAnvilDemoStore.getState().enable();
	const id = demoRunId("rank-16");

	const { run: again } = await anvilDemoClient.anvilRuns.rerun.mutate({ id });
	expect(again).toMatchObject({ status: "queued" });
	expect(again?.id).not.toBe(id);

	const { run: seeded } = await anvilDemoClient.anvilRuns.rerun.mutate({
		id,
		seed: 7,
	});
	expect(seeded?.spec.seed).toBe(7);

	const resumed = await anvilDemoClient.anvilRuns.resume.mutate({ id });
	expect(resumed).toMatchObject({ status: "queued" });
	expect(resumed?.spec.resume?.runId).toBe(id);
	expect((await runs()).map((run) => run.id as string)).toContain(
		resumed?.id as string,
	);
});

test("an experiment can be started and stopped in the demo", async () => {
	useAnvilDemoStore.getState().enable();
	const { experiments } = anvilDemoClient.anvilRuns;

	const started = await experiments.start.mutate({
		projectId: "support",
		goal: "Lower the validation loss",
		metric: "validation_loss",
		direction: "min",
	});
	expect(await experiments.get.query({ id: started.id })).toMatchObject({
		goal: "Lower the validation loss",
		status: "active",
	});
	await experiments.stop.mutate({ id: started.id });
	const listed = await experiments.list.query({});
	expect(listed.map(({ id, status }) => [id, status])).toContainEqual([
		started.id,
		"stopped",
	]);
});

test("a call that the demo does not answer says so", async () => {
	useAnvilDemoStore.getState().enable();
	await expect(anvilDemoClient.anvilRuns.limits.query()).rejects.toThrow(
		"Unsupported demo operation: anvilRuns.limits",
	);
});
