import { runLabelsSchema } from "@anvil/core";
import type {
	RunRecord,
	TrainingRunRow,
} from "renderer/routes/_authenticated/_dashboard/training/types";
import type { DemoHost, RunHandlers } from "./handler";

/** Only what the list of a real host has, so the demo cannot hide a missing field. */
function demoRunRow({
	artifacts,
	provenance,
	progress: _progress,
	logTail: _logTail,
	logTruncated: _logTruncated,
	hypothesis: _hypothesis,
	conclusion: _conclusion,
	...row
}: RunRecord): TrainingRunRow {
	return {
		...row,
		metrics: artifacts.metrics,
		hasSavedCode: !!provenance?.snapshot,
	};
}

export function changeRun(
	{ update }: DemoHost,
	id: string,
	change: (run: RunRecord) => RunRecord,
) {
	update((state) => ({
		...state,
		runs: state.runs.map((run) => (run.id === id ? change(run) : run)),
	}));
}

const findRun = ({ demo }: DemoHost, id: string) =>
	demo.runs.find((run) => run.id === id);

export const recordHandlers: RunHandlers = {
	list: (_, { demo }) => demo.runs.map(demoRunRow),
	get: ({ id }, host) => findRun(host, id) ?? null,
	note: ({ id, ...notes }, host) => {
		changeRun(host, id, (run) => ({ ...run, ...notes }));
		return findRun(host, id) ?? null;
	},
	label: ({ id, ...labels }, host) => {
		const { name, tags, pinned, archived } = runLabelsSchema.parse(labels);
		changeRun(host, id, (run) => ({
			...run,
			spec: { ...run.spec, name: name ?? run.spec.name },
			tags: tags ?? run.tags,
			pinnedAt: pinned === undefined ? run.pinnedAt : +pinned,
			archivedAt: archived === undefined ? run.archivedAt : +archived,
		}));
		return null;
	},
	cancel: ({ id }, host) => {
		const run = findRun(host, id);
		if (run?.status !== "running" && run?.status !== "queued") return run;
		const canceled = {
			...run,
			status: "canceled" as const,
			finishedAt: Date.now(),
		};
		changeRun(host, id, () => canceled);
		return canceled;
	},
	remove: ({ id }, { update }) => {
		update((state) => ({
			...state,
			runs: state.runs.filter((run) => run.id !== id),
		}));
		return null;
	},
};
