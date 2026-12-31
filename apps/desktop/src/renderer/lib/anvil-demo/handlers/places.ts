import {
	type Machine,
	machineInputSchema,
	type ProviderId,
	type ProviderStatus,
	providerIds,
	spendingLimitsSchema,
} from "@anvil/core";
import { DEMO_GPUS, demoCheck, demoCosts } from "../places";
import type { DemoData } from "../store";
import type { DemoHandlers, DemoHost, HostClient } from "./handler";

const check = (target: string) =>
	demoCheck(Date.now(), !target.includes("old"));

const status = (
	provider: ProviderId,
	connected: DemoData["connected"],
): ProviderStatus => ({
	provider,
	supported: true,
	connected: connected.includes(provider),
	problem: null,
});

function setConnected(
	{ demo, update }: DemoHost,
	provider: ProviderId,
	isConnected: boolean,
) {
	const others = demo.connected.filter((id) => id !== provider);
	const connected = isConnected ? [...others, provider] : others;
	update((state) => ({ ...state, connected }));
	return status(provider, connected);
}

export const placeHandlers: DemoHandlers<HostClient["anvilPlaces"]> = {
	machines: (_, { demo }) => demo.machines,
	checkMachine: ({ target }) => check(target),
	addMachine: (input, { update }) => {
		const added = machineInputSchema.parse(input);
		const saved: Machine = {
			...added,
			id: crypto.randomUUID(),
			createdAt: Date.now(),
			lastCheck: check(added.target),
		};
		update((state) => ({ ...state, machines: [...state.machines, saved] }));
		return saved;
	},
	refreshMachine: ({ id }, { demo, update }) => {
		const machine = demo.machines.find((entry) => entry.id === id);
		if (!machine) throw new Error("That machine is not saved.");
		const checked = { ...machine, lastCheck: check(machine.target) };
		update((state) => ({
			...state,
			machines: state.machines.map((entry) =>
				entry.id === id ? checked : entry,
			),
		}));
		return checked;
	},
	removeMachine: ({ id }, { update }) => {
		update((state) => ({
			...state,
			machines: state.machines.filter((machine) => machine.id !== id),
		}));
		return null;
	},
	providers: (_, { demo }) =>
		providerIds.map((id) => status(id, demo.connected)),
	// The demo never keeps the key.
	connectProvider: ({ provider }, host) => setConnected(host, provider, true),
	disconnectProvider: ({ provider }, host) =>
		setConnected(host, provider, false),
	providerGpus: ({ provider }) => DEMO_GPUS[provider],
	costs: (_, { demo }) => demoCosts(demo),
	setSpendingLimits: (input, { update }) => {
		const spendingLimits = spendingLimitsSchema.parse(input);
		update((state) => ({ ...state, spendingLimits }));
		return spendingLimits;
	},
};
