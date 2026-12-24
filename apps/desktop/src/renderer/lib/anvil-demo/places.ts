import {
	type Charge,
	type Costs,
	type Machine,
	type MachineCheck,
	machineInputSchema,
	maxRunUsd,
	type ProviderGpu,
	type ProviderId,
	type ProviderStatus,
	providerIds,
	spendingLimitsSchema,
} from "@anvil/core";
import type { RunRecord } from "renderer/routes/_authenticated/_dashboard/training/types";
import { demoRunId, makeDemoRuns } from "./fixtures";
import type { DemoData } from "./store";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const DEMO_LAB_ID = "00000000-0000-4000-b000-000000000001";
const DEMO_OLD_ID = "00000000-0000-4000-b000-000000000002";
const RTX_4090 = "NVIDIA GeForce RTX 4090";
const A100 = "NVIDIA A100 80GB PCIe";

export const DEMO_GPUS: ProviderGpu[] = [
	[RTX_4090, "RTX 4090", 24, 0.69],
	[A100, "A100", 80, 1.89],
	["NVIDIA H100 80GB HBM3", "H100", 80, 2.99],
].map(([gpuType, name, memoryGiB, usdPerHour]) => ({
	gpuType: String(gpuType),
	name: String(name),
	memoryGiB: Number(memoryGiB),
	usdPerHour: Number(usdPerHour),
	available: true,
}));

export const DEMO_BASETEN_GPUS: ProviderGpu[] = [
	["A100", 80, 4],
	["H100", 80, 6.5],
].map(([gpuType, memoryGiB, usdPerHour]) => ({
	gpuType: String(gpuType),
	name: String(gpuType),
	memoryGiB: Number(memoryGiB),
	usdPerHour: Number(usdPerHour),
	available: true,
}));

function demoCheck(now: number, reachable: boolean): MachineCheck {
	return {
		checkedAt: now - 2 * MINUTE,
		reachable,
		problem: reachable
			? null
			: "ssh: connect to host old-server port 22: Connection timed out",
		platform: reachable ? "Linux x86_64" : null,
		python: reachable ? "Python 3.12.8" : null,
		gpus: reachable
			? [
					{
						index: 0,
						name: RTX_4090,
						memoryMiB: 24564,
						usedMiB: 17408,
						utilization: 91,
						temperatureC: 67,
						powerW: 388,
						powerLimitW: 450,
					},
				]
			: [],
		memoryBytes: reachable ? 64 * 1024 ** 3 : null,
		freeDiskBytes: reachable ? 410_000_000_000 : null,
	};
}

export function makeDemoMachines(now: number): Machine[] {
	return [
		{ id: DEMO_LAB_ID, name: "lab-box", reachable: true },
		{ id: DEMO_OLD_ID, name: "old-server", reachable: false },
	].map(({ id, name, reachable }) => ({
		id,
		name,
		target: `shop@${name}`,
		interpreter: "python3",
		createdAt: now - 30 * DAY,
		lastCheck: demoCheck(now, reachable),
	}));
}

const runpod = (gpuType: string) => ({
	kind: "provider" as const,
	provider: "runpod" as const,
	gpuType,
});

/** Runs on other machines and rented GPUs, made from the local demo runs. */
export function makeDemoRemoteRuns(now: number): RunRecord[] {
	const local = makeDemoRuns(now);
	const copy = (
		source: string,
		index: number,
		name: string,
		age: number,
		fields: Partial<RunRecord>,
	): RunRecord => {
		const template = local.find(({ id }) => id === demoRunId(source));
		if (!template) throw new Error("Demo run template is unavailable.");
		const createdAt = now - age * MINUTE;
		return {
			...template,
			id: `00000000-0000-4000-8000-${String(900 + index).padStart(12, "0")}`,
			spec: {
				...template.spec,
				name,
				gpuIds: [],
				limits: { maxMinutes: 120 },
			},
			createdAt,
			startedAt: createdAt + 10_000,
			finishedAt: template.finishedAt === null ? null : createdAt + 38 * MINUTE,
			experimentId: null,
			hypothesis: null,
			conclusion: null,
			...fields,
		};
	};
	return [
		copy("stories-transformer", 1, "Contract tagger · seed 1", 31, {
			projectId: "evals",
			place: { kind: "ssh", machineId: DEMO_LAB_ID },
			startedBy: "user",
		}),
		copy("stories-transformer", 2, "Long context test", 82, {
			projectId: "stories",
			place: { kind: "ssh", machineId: DEMO_OLD_ID },
			startedBy: "user",
			contactLostAt: now - 14 * MINUTE,
		}),
		copy("rank-32", 3, "Support tickets · rank 32", 118, {
			place: runpod(A100),
			startedBy: "agent",
			usdPerHour: 1.89,
			billedUsd: 1.2,
		}),
	];
}

const PAST_CHARGES: [
	daysAgo: number,
	name: string,
	usd: number,
	startedBy: Charge["startedBy"],
	projectId: string,
][] = [
	[2, "Support tickets · rank 16, draft", 0.49, "user", "support"],
	[5, "Contract tagger · rank 32", 1.42, "agent", "evals"],
	[9, "Support tickets · learning rate 2e-4", 0.84, "agent", "support"],
	[13, "Contract tagger · more data", 2.02, "user", "evals"],
];

function demoCosts({ runs, now, spendingLimits }: DemoData): Costs {
	const date = new Date(now);
	const monthStart = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
	const rented = runs.filter(
		(run) => run.place?.kind === "provider" && run.startedAt !== null,
	);
	const charges: Charge[] = [
		...rented.map((run): Charge => {
			const usdPerHour = run.usdPerHour ?? 0;
			const startedAt = run.startedAt ?? now;
			return {
				runId: run.id,
				runName: run.spec.name,
				projectId: run.projectId,
				provider:
					run.place?.kind === "provider" ? run.place.provider : "runpod",
				gpuType: run.place?.kind === "provider" ? run.place.gpuType : RTX_4090,
				startedBy: run.startedBy ?? "user",
				startedAt,
				finishedAt: run.finishedAt,
				usdPerHour,
				usd:
					run.billedUsd ??
					maxRunUsd(usdPerHour, ((run.finishedAt ?? now) - startedAt) / MINUTE),
				confirmed: typeof run.billedUsd === "number",
			};
		}),
		...PAST_CHARGES.map(
			([daysAgo, runName, usd, startedBy, projectId]): Charge => {
				const startedAt = Math.max(monthStart, now - daysAgo * DAY);
				return {
					runId: `past-${daysAgo}`,
					runName,
					projectId,
					provider: "runpod",
					gpuType: RTX_4090,
					startedBy,
					startedAt,
					finishedAt: startedAt + (usd / 0.69) * 60 * MINUTE,
					usdPerHour: 0.69,
					usd,
					confirmed: true,
				};
			},
		),
	];
	return {
		monthStart,
		spentUsd: charges.reduce((sum, { usd }) => sum + usd, 0),
		reservedUsd: 0,
		limits: spendingLimits,
		charges,
	};
}

function demoProviders({ connected }: DemoData): ProviderStatus[] {
	return providerIds.map((provider) => ({
		provider,
		supported: true,
		connected: connected.includes(provider),
		problem: null,
	}));
}

export function respondToPlaces(
	path: string,
	input: Record<string, unknown>,
	demo: DemoData,
	update: (apply: (demo: DemoData) => DemoData) => void,
) {
	const reachable = (target: unknown) => !String(target).includes("old");
	const machine = () => {
		const found = demo.machines.find(({ id }) => id === input.id);
		if (!found) throw new Error("That machine is not saved.");
		return found;
	};
	switch (path) {
		case "anvilPlaces.machines":
			return demo.machines;
		case "anvilPlaces.checkMachine":
			return demoCheck(Date.now(), reachable(input.target));
		case "anvilPlaces.addMachine": {
			const added = machineInputSchema.parse(input);
			const saved: Machine = {
				...added,
				id: crypto.randomUUID(),
				createdAt: Date.now(),
				lastCheck: demoCheck(Date.now(), reachable(added.target)),
			};
			update((state) => ({ ...state, machines: [...state.machines, saved] }));
			return saved;
		}
		case "anvilPlaces.refreshMachine": {
			const checked = {
				...machine(),
				lastCheck: demoCheck(Date.now(), reachable(machine().target)),
			};
			update((state) => ({
				...state,
				machines: state.machines.map((entry) =>
					entry.id === checked.id ? checked : entry,
				),
			}));
			return checked;
		}
		case "anvilPlaces.removeMachine":
			update((state) => ({
				...state,
				machines: state.machines.filter(({ id }) => id !== input.id),
			}));
			return null;
		case "anvilPlaces.providers":
			return demoProviders(demo);
		case "anvilPlaces.connectProvider":
		case "anvilPlaces.disconnectProvider": {
			// The demo never keeps the key.
			const connected = demo.connected.filter((id) => id !== input.provider);
			if (path === "anvilPlaces.connectProvider")
				connected.push(input.provider as ProviderId);
			update((state) => ({ ...state, connected }));
			return demoProviders({ ...demo, connected }).find(
				({ provider }) => provider === input.provider,
			);
		}
		case "anvilPlaces.providerGpus":
			return input.provider === "baseten" ? DEMO_BASETEN_GPUS : DEMO_GPUS;
		case "anvilPlaces.costs":
			return demoCosts(demo);
		case "anvilPlaces.setSpendingLimits": {
			const spendingLimits = spendingLimitsSchema.parse(input);
			update((state) => ({ ...state, spendingLimits }));
			return spendingLimits;
		}
		default:
			throw new Error(`Unsupported demo operation: ${path}`);
	}
}

/** A paid run that an agent asks for, so the demo shows the approval. */
export function makeDemoProposal(now: number) {
	return {
		id: "00000000-0000-4000-c000-000000000001",
		projectId: "support",
		workspaceId: null,
		spec: {
			version: 1 as const,
			name: "Support tickets · rank 64",
			command: "python3",
			args: ["train.py", "--rank", "64"],
			gpuIds: [],
			limits: { maxMinutes: 120 },
		},
		createdAt: now - 3 * MINUTE,
		status: "pending" as "pending" | "approved" | "declined",
		experimentId: null,
		hypothesis: null,
		place: runpod(RTX_4090),
		usdPerHour: 0.69,
	};
}
