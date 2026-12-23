import {
	type Costs,
	type Machine,
	type MachineCheck,
	machineInputSchema,
	type ProviderGpu,
	type ProviderId,
	type ProviderStatus,
	providerIds,
	type SpendingLimits,
	spendingLimitsSchema,
} from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "../../index";
import { localRun } from "../anvil-runs/anvil-runs";

function assertSupported(provider: ProviderId) {
	if (provider !== "runpod")
		throw new TRPCError({
			code: "NOT_IMPLEMENTED",
			message: "Anvil cannot train there yet.",
		});
}

const machineId = z.object({ id: z.uuid() });
const provider = z.object({ provider: z.enum(providerIds) });

export const anvilPlacesRouter = router({
	machines: localRun.query(({ ctx }): Machine[] =>
		ctx.anvilRuns.places.machines.list(),
	),
	/** Connects and looks at the machine. It saves nothing. */
	checkMachine: localRun
		.input(machineInputSchema.omit({ name: true }))
		.mutation(
			({ ctx, input }): Promise<MachineCheck> =>
				ctx.anvilRuns.places.machines.check(input),
		),
	addMachine: localRun
		.input(machineInputSchema)
		.mutation(
			({ ctx, input }): Promise<Machine> =>
				ctx.anvilRuns.places.machines.add(input),
		),
	/** Checks a saved machine again and saves the result. */
	refreshMachine: localRun
		.input(machineId)
		.mutation(
			({ ctx, input }): Promise<Machine> =>
				ctx.anvilRuns.places.machines.refresh(input.id),
		),
	removeMachine: localRun
		.input(machineId)
		.mutation(({ ctx, input }): void =>
			ctx.anvilRuns.places.machines.remove(input.id),
		),
	providers: localRun.query(
		({ ctx }): Promise<ProviderStatus[]> => ctx.anvilRuns.places.statuses(),
	),
	/** The key goes to the system keychain. No procedure returns it. */
	connectProvider: localRun
		.input(provider.extend({ apiKey: z.string().trim().min(1).max(4096) }))
		.mutation(({ ctx, input }): Promise<ProviderStatus> => {
			assertSupported(input.provider);
			return ctx.anvilRuns.places.runpod.connect(input.apiKey);
		}),
	disconnectProvider: localRun
		.input(provider)
		.mutation(({ ctx, input }): Promise<ProviderStatus> => {
			assertSupported(input.provider);
			return ctx.anvilRuns.places.runpod.disconnect();
		}),
	providerGpus: localRun
		.input(provider)
		.query(({ ctx, input }): Promise<ProviderGpu[]> => {
			assertSupported(input.provider);
			return ctx.anvilRuns.places.runpod.gpus();
		}),
	costs: localRun.query(
		({ ctx }): Costs => ctx.anvilRuns.places.spending.costs(),
	),
	/** For the desktop. No agent tool and no CLI command calls it. */
	setSpendingLimits: localRun
		.input(spendingLimitsSchema)
		.mutation(
			({ ctx, input }): SpendingLimits =>
				ctx.anvilRuns.places.spending.setLimits(input),
		),
});
