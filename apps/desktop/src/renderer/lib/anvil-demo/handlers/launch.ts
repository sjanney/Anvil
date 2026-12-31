import {
	guidedRunSchema,
	guidedRunSpec,
	runPlaceSchema,
	runSpecSchema,
} from "@anvil/core";
import type { RunRecord } from "renderer/routes/_authenticated/_dashboard/training/types";
import { demoRunId } from "../fixtures";
import { DEMO_GPUS } from "../places";
import type { DemoData } from "../store";
import type { DemoHost, RunHandlers } from "./handler";

const MOST_RUNS = 40;

/** What a run has before it starts. */
const notStarted = {
	status: "queued",
	startedAt: null,
	finishedAt: null,
} as const;

const noOutput = (run: RunRecord) => ({
	progress: { samples: [], checkpoints: [] },
	artifacts: { ...run.artifacts, metrics: null, checkpoints: [] },
});

function addRun({ update }: DemoHost, run: RunRecord) {
	update((state) => ({
		...state,
		runs: [run, ...state.runs].slice(0, MOST_RUNS),
	}));
	return run;
}

export function demoTemplate(runs: RunRecord[], name: string) {
	const template = runs.find(({ id }) => id === demoRunId(name));
	if (!template) throw new Error("Demo run template is unavailable.");
	return template;
}

function demoPrice(input: unknown) {
	const place = runPlaceSchema.optional().parse(input);
	if (place?.kind !== "provider") return null;
	const gpu = DEMO_GPUS[place.provider].find(
		({ gpuType }) => gpuType === place.gpuType,
	);
	return gpu?.usdPerHour ?? null;
}

/** A run that ends as soon as it starts. */
export function addFinishedRun(
	host: DemoHost,
	template: RunRecord,
	{ id = crypto.randomUUID(), ...input }: { id?: string; projectId: string },
	fields: Pick<RunRecord, "spec" | "configuration"> & { place?: unknown },
) {
	const now = Date.now();
	const { place, ...rest } = fields;
	return addRun(host, {
		...template,
		...rest,
		id,
		projectId: input.projectId,
		createdAt: now - 4000,
		startedAt: now - 3500,
		finishedAt: now,
		place: runPlaceSchema.optional().parse(place) ?? null,
		startedBy: "user",
		usdPerHour: demoPrice(place),
	});
}

/** A copy of a run that waits to start, as Run again and Resume give. */
function relaunch(
	host: DemoHost,
	id: string,
	change: (run: RunRecord) => Partial<RunRecord["spec"]>,
) {
	const run = host.demo.runs.find((entry) => entry.id === id);
	if (!run) throw new Error("Demo run is unavailable.");
	return addRun(host, {
		...run,
		...notStarted,
		...noOutput(run),
		id: crypto.randomUUID(),
		spec: { ...run.spec, resume: undefined, ...change(run) },
		startedBy: "user",
		createdAt: Date.now(),
		exitCode: null,
		logTail: "",
	});
}

function approvedRun(
	runs: RunRecord[],
	{ id, projectId, spec, place, usdPerHour }: DemoData["proposals"][number],
): RunRecord {
	const template = demoTemplate(runs, "rank-16");
	return {
		...template,
		...notStarted,
		...noOutput(template),
		id,
		projectId,
		spec,
		place,
		usdPerHour,
		startedBy: "agent",
		createdAt: Date.now(),
		experimentId: null,
	};
}

export const launchHandlers: RunHandlers = {
	launch: (input, host) =>
		addFinishedRun(host, demoTemplate(host.demo.runs, "rank-16"), input, {
			spec: runSpecSchema.parse(input.spec),
			configuration: { recipe: "project-script" },
			place: input.place,
		}),
	launchGuided: (input, host) =>
		addFinishedRun(host, demoTemplate(host.demo.runs, "rank-16"), input, {
			spec: guidedRunSpec(
				guidedRunSchema.parse(input.run),
				host.demo.python ?? undefined,
			),
			configuration: { recipe: "project-script" },
			place: input.place,
		}),
	rerun: ({ id, seed }, host) => ({
		run: relaunch(host, id, ({ spec }) => ({ seed: seed ?? spec.seed })),
	}),
	resume: ({ id, checkpoint }, host) =>
		relaunch(host, id, ({ artifacts }) => ({
			resume: {
				runId: id,
				checkpoint: checkpoint ?? artifacts.checkpoints.at(-1) ?? "latest",
			},
		})),
	proposals: (_, { demo }) =>
		demo.proposals.filter(({ status }) => status === "pending"),
	proposal: ({ id }, { demo }) =>
		demo.proposals.find((proposal) => proposal.id === id) ?? null,
	resolveProposal: ({ id, approve }, { demo, update }) => {
		const found = demo.proposals.find((proposal) => proposal.id === id);
		if (!found) throw new Error("The run plan is not there.");
		const resolved = {
			...found,
			status: approve ? ("approved" as const) : ("declined" as const),
		};
		update((state) => ({
			...state,
			proposals: [resolved],
			runs: approve
				? [approvedRun(state.runs, resolved), ...state.runs]
				: state.runs,
		}));
		return resolved;
	},
};
