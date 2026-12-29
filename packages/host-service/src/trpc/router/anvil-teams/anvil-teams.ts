import {
	teamInputSchema,
	teamTaskInputSchema,
	teamTaskReportSchema,
} from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { TerminalAgentStore } from "../../../terminal-agents/store";
import { machineOnlyProcedure, router } from "../../index";

const localTeam = machineOnlyProcedure.use(({ ctx, next }) => {
	if (!ctx.isLocalCaller || !ctx.runtime.anvilTeams)
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "Agent teams require a local macOS or Linux host.",
		});
	return next({ ctx: { teams: ctx.runtime.anvilTeams } });
});

const id = z.object({ id: z.uuid() });
/** Terminal of the agent that asks, so Anvil does not report its own action to it. */
const terminalId = z.string().min(1).max(200).optional();
const text = z.string().trim().min(1).max(4000);

function callingAgent(store: TerminalAgentStore, terminal?: string) {
	const agent = terminal ? store.getChatOrTerminalAgent(terminal) : undefined;
	return agent?.endedAt === undefined ? agent : undefined;
}

export const anvilTeamsRouter = router({
	list: localTeam.query(({ ctx }) => ctx.teams.list()),
	get: localTeam.input(id).query(({ ctx, input }) => ctx.teams.get(input.id)),
	start: localTeam
		.input(
			teamInputSchema.extend({
				projectId: z.string().min(1),
				workspaceId: z.string().min(1).optional(),
				terminalId,
			}),
		)
		.mutation(({ ctx, input: { terminalId: terminal, ...input } }) =>
			ctx.teams.start(input, callingAgent(ctx.terminalAgentStore, terminal)),
		),
	addTasks: localTeam
		.input(id.extend({ tasks: z.array(teamTaskInputSchema).min(1).max(50) }))
		.mutation(({ ctx, input }) => ctx.teams.addTasks(input.id, input.tasks)),
	finish: localTeam
		.input(id.extend({ conclusion: text }))
		.mutation(({ ctx, input }) => ctx.teams.finish(input.id, input.conclusion)),
	stop: localTeam
		.input(id.extend({ terminalId }))
		.mutation(({ ctx, input }) =>
			ctx.teams.stopTeam(input.id, input.terminalId),
		),
	stopTask: localTeam
		.input(id.extend({ terminalId }))
		.mutation(({ ctx, input }) =>
			ctx.teams.stopTask(input.id, input.terminalId),
		),
	continueTask: localTeam
		.input(
			id.extend({
				message: text.optional(),
				/** The app sets it. Without it the message is from the lead agent. */
				fromUser: z.boolean().optional(),
			}),
		)
		.mutation(({ ctx, input }) =>
			ctx.teams.continueTask(input.id, input.message, input.fromUser),
		),
	reportDone: localTeam
		.input(
			teamTaskReportSchema.extend({
				id: z.uuid(),
				allowUncommitted: z.boolean().optional(),
			}),
		)
		.mutation(({ ctx, input: { id, allowUncommitted, ...report } }) =>
			ctx.teams.reportDone(id, report, allowUncommitted),
		),
	reportBlocked: localTeam
		.input(id.extend({ reason: text, needs: text.optional() }))
		.mutation(({ ctx, input }) =>
			ctx.teams.reportBlocked(input.id, input.reason, input.needs),
		),
});
