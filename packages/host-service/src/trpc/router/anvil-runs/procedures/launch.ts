import {
	type RunConfiguration,
	type RunPlace,
	type RunSpec,
	runPlaceSchema,
	runSpecSchema,
} from "@anvil/core";
import { z } from "zod";
import type { AnvilRuns } from "../../../../runtime/anvil-runs/anvil-runs";
import type { TerminalAgentStore } from "../../../../terminal-agents/store";
import { localRun } from "../local-run";
import { guidedInput, prepareGuided } from "../prepare-guided";
import {
	assertData,
	assertTarget,
	freeOnly,
	links,
	newLinks,
	newRunId,
	runId,
	runLinks,
	startedBy,
	withNotice,
} from "../run-input";

interface LaunchContext {
	anvilRuns: AnvilRuns;
	terminalAgentStore: TerminalAgentStore;
}

type LaunchInput = z.output<typeof runLinks> & {
	id?: string;
	projectId: string;
	workspaceId?: string;
	place?: RunPlace;
};

/** Queues a new run. */
async function launchRun(
	{ anvilRuns, terminalAgentStore }: LaunchContext,
	input: LaunchInput,
	spec: RunSpec,
	configuration?: RunConfiguration,
) {
	const linked = newLinks(anvilRuns, input, terminalAgentStore);
	const { id, place, projectId, workspaceId } = input;
	const run = await anvilRuns.launcher.launch(
		{ projectId, workspaceId },
		spec,
		{ ...linked, id, place, startedBy: startedBy(input), configuration },
	);
	return run && withNotice(run, input, linked);
}

/** Shows a new run to a person, with the price that the host looked up. */
async function proposeRun(
	{ anvilRuns, terminalAgentStore }: LaunchContext,
	input: LaunchInput,
	spec: RunSpec,
	configuration?: RunConfiguration,
) {
	const { place, projectId, workspaceId } = input;
	const priced = await anvilRuns.checks.price(spec, { place });
	const linked = newLinks(anvilRuns, input, terminalAgentStore);
	await anvilRuns.checks.metricIsWritten(linked.experimentId);
	const proposal = anvilRuns.proposals.add(
		{ projectId, workspaceId },
		priced.spec,
		{ ...linked, place, configuration, usdPerHour: priced.usdPerHour },
	);
	return { ...proposal, anvilProposalId: proposal.id };
}

/** Everything that starts a run, or asks a person to. */
export const launchProcedures = {
	launch: localRun
		.input(
			runLinks.extend({
				id: z.uuid().optional(),
				projectId: z.string().min(1),
				spec: runSpecSchema,
				workspaceId: z.string().min(1).optional(),
				place: runPlaceSchema.optional(),
			}),
		)
		.mutation(({ ctx, input }) => {
			assertTarget(ctx.anvilRuns, input);
			assertData(ctx.anvilRuns, input, input.spec);
			return launchRun(ctx, input, input.spec);
		}),
	launchGuided: localRun
		.input(guidedInput.extend({ id: z.uuid().optional() }))
		.mutation(async ({ ctx, input }) => {
			const { spec, configuration } = await prepareGuided(ctx.anvilRuns, input);
			return launchRun(ctx, input, spec, configuration);
		}),
	rerun: localRun
		.input(
			runLinks.extend({
				id: z.uuid(),
				seed: runSpecSchema.shape.seed,
				name: runSpecSchema.shape.name.optional(),
				exact: z.boolean().optional(),
				newId: newRunId,
				place: runPlaceSchema.optional(),
				freeOnly,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const { id, seed, name, exact, newId, place, freeOnly, ...rest } = input;
			const linked = links(rest, ctx.terminalAgentStore);
			const { run, differences } = await ctx.anvilRuns.launcher.rerun(id, {
				...linked,
				newId,
				place,
				startedBy: startedBy(rest, freeOnly),
				seed,
				name,
				exact,
			});
			return { run: run && withNotice(run, rest, linked), differences };
		}),
	resume: localRun
		.input(
			runLinks.extend({
				id: z.uuid(),
				checkpoint: z.string().min(1).max(255).optional(),
				name: runSpecSchema.shape.name.optional(),
				maxMinutes: z.number().int().min(1).optional(),
				newId: newRunId,
				place: runPlaceSchema.optional(),
				freeOnly,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const {
				id,
				checkpoint,
				name,
				maxMinutes,
				newId,
				place,
				freeOnly,
				...rest
			} = input;
			const linked = links(rest, ctx.terminalAgentStore);
			const run = await ctx.anvilRuns.launcher.resume(id, {
				...linked,
				newId,
				place,
				startedBy: startedBy(rest, freeOnly),
				checkpoint,
				name,
				maxMinutes,
			});
			return run && withNotice(run, rest, linked);
		}),
	propose: localRun
		.input(
			runLinks.extend({
				projectId: z.string().min(1),
				workspaceId: z.string().min(1).optional(),
				spec: runSpecSchema,
				place: runPlaceSchema.optional(),
			}),
		)
		.mutation(({ ctx, input }) => {
			assertTarget(ctx.anvilRuns, input);
			assertData(ctx.anvilRuns, input, input.spec);
			return proposeRun(ctx, input, input.spec);
		}),
	proposeGuided: localRun
		.input(guidedInput)
		.mutation(async ({ ctx, input }) => {
			const { spec, configuration } = await prepareGuided(ctx.anvilRuns, input);
			return proposeRun(ctx, input, spec, configuration);
		}),
	proposals: localRun.query(({ ctx }) => ctx.anvilRuns.proposals.list()),
	proposal: localRun
		.input(runId)
		.query(({ ctx, input }) => ctx.anvilRuns.proposals.find(input.id) ?? null),
	resolveProposal: localRun
		.input(
			runId.extend({ approve: z.boolean(), spec: runSpecSchema.optional() }),
		)
		.mutation(({ ctx, input }) =>
			input.approve
				? ctx.anvilRuns.proposals.approve(input.id, input.spec)
				: ctx.anvilRuns.proposals.decline(input.id),
		),
};
