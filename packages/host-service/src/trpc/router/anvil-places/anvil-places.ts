import {
	type Costs,
	type Machine,
	type MachineCheck,
	machineInputSchema,
	type ProviderGpu,
	type ProviderStatus,
	providerIds,
	type SpendingLimits,
	spendingLimitsSchema,
} from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "../../index";
import { localRun } from "../anvil-runs/anvil-runs";

function notBuilt(): never {
	throw new TRPCError({
		code: "NOT_IMPLEMENTED",
		message: "Anvil cannot train on another machine yet.",
	});
}

const machineId = z.object({ id: z.uuid() });
const provider = z.object({ provider: z.enum(providerIds) });

export const anvilPlacesRouter = router({
	machines: localRun.query((): Machine[] => notBuilt()),
	/** Connects and looks at the machine. It saves nothing. */
	checkMachine: localRun
		.input(machineInputSchema.omit({ name: true }))
		.mutation((): Promise<MachineCheck> => notBuilt()),
	addMachine: localRun
		.input(machineInputSchema)
		.mutation((): Promise<Machine> => notBuilt()),
	/** Checks a saved machine again and saves the result. */
	refreshMachine: localRun
		.input(machineId)
		.mutation((): Promise<Machine> => notBuilt()),
	removeMachine: localRun.input(machineId).mutation((): void => notBuilt()),
	providers: localRun.query((): Promise<ProviderStatus[]> => notBuilt()),
	/** The key goes to the system keychain. No procedure returns it. */
	connectProvider: localRun
		.input(provider.extend({ apiKey: z.string().trim().min(1).max(4096) }))
		.mutation((): Promise<ProviderStatus> => notBuilt()),
	disconnectProvider: localRun
		.input(provider)
		.mutation((): Promise<ProviderStatus> => notBuilt()),
	providerGpus: localRun
		.input(provider)
		.query((): Promise<ProviderGpu[]> => notBuilt()),
	costs: localRun.query((): Costs => notBuilt()),
	setSpendingLimits: localRun
		.input(spendingLimitsSchema)
		.mutation((): SpendingLimits => notBuilt()),
});
