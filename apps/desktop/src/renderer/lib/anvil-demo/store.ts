import { DEFAULT_TRAINING_LIMITS, type TrainingLimits } from "@anvil/core";
import type { SessionClient } from "@superset/chat/client";
import type { TeamDetails } from "renderer/routes/_authenticated/_dashboard/training/teams/types";
import type { RunRecord } from "renderer/routes/_authenticated/_dashboard/training/types";
import { create } from "zustand";
import { DEMO_MODELS, makeDemoRuns } from "./fixtures";
import { createDemoSessionClient } from "./session";
import { makeDemoTeams } from "./teams";

export interface DemoData {
	id: string;
	now: number;
	runs: RunRecord[];
	teams: TeamDetails[];
	downloads: string[];
	chat: SessionClient;
	python: string | null;
	limits: TrainingLimits;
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
				runs: makeDemoRuns(now),
				teams: makeDemoTeams(now),
				downloads: [DEMO_MODELS[0].id, DEMO_MODELS[2].id],
				python: "/usr/bin/python3",
				limits: DEFAULT_TRAINING_LIMITS,
			},
		});
	},
	disable: () => set({ demo: null }),
	update: (apply) => set(({ demo }) => ({ demo: demo ? apply(demo) : null })),
}));
