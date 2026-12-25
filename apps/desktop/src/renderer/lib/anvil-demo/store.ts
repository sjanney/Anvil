import {
	DEFAULT_TRAINING_LIMITS,
	type Machine,
	type ProviderId,
	type SpendingLimits,
	type TrainingLimits,
} from "@anvil/core";
import type { SessionClient } from "@superset/chat/client";
import type { TestSet } from "renderer/routes/_authenticated/_dashboard/training/evals/hooks/useTestSets";
import type { TeamDetails } from "renderer/routes/_authenticated/_dashboard/training/teams/types";
import type { RunRecord } from "renderer/routes/_authenticated/_dashboard/training/types";
import { create } from "zustand";
import { DEMO_MODELS, type DemoExperiment, makeDemoRuns } from "./fixtures";
import {
	makeDemoMachines,
	makeDemoProposal,
	makeDemoRemoteRuns,
} from "./places";
import { createDemoSessionClient } from "./session";
import { makeDemoTeams } from "./teams";
import { makeDemoTestSets } from "./test-sets";

export interface DemoData {
	id: string;
	now: number;
	runs: RunRecord[];
	teams: TeamDetails[];
	/** The newest first. */
	testSets: TestSet[];
	downloads: string[];
	chat: SessionClient;
	python: string | null;
	limits: TrainingLimits;
	machines: Machine[];
	connected: ProviderId[];
	spendingLimits: SpendingLimits;
	proposals: ReturnType<typeof makeDemoProposal>[];
	/** Experiments started in the demo, beside the sample one. */
	experiments: DemoExperiment[];
	stoppedExperiments: string[];
}

export const useAnvilDemoStore = create<{
	demo: DemoData | null;
	enable: () => void;
	disable: () => void;
	update: (apply: (demo: DemoData) => DemoData) => void;
}>((set) => ({
	demo: null,
	enable: () => {
		const now = Date.now();
		const id = crypto.randomUUID();
		set({
			demo: {
				id,
				chat: createDemoSessionClient(id, now),
				now,
				runs: [...makeDemoRuns(now), ...makeDemoRemoteRuns(now)].toSorted(
					(a, b) => b.createdAt - a.createdAt,
				),
				teams: makeDemoTeams(now),
				testSets: makeDemoTestSets(now),
				downloads: [DEMO_MODELS[0].id, DEMO_MODELS[2].id],
				python: "/usr/bin/python3",
				limits: DEFAULT_TRAINING_LIMITS,
				machines: makeDemoMachines(now),
				connected: ["runpod"],
				spendingLimits: { maxUsdPerMonth: 20, maxUsdPerRun: 5 },
				proposals: [makeDemoProposal(now)],
				experiments: [],
				stoppedExperiments: [],
			},
		});
	},
	disable: () => set({ demo: null }),
	update: (apply) => set(({ demo }) => ({ demo: demo ? apply(demo) : null })),
}));
