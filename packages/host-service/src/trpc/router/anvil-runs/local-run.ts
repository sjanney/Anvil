import { TRPCError } from "@trpc/server";
import { TrainingError } from "../../../runtime/anvil-runs/training-error";
import { machineOnlyProcedure } from "../../index";

/** The base of every procedure that reads or changes runs. Only this machine can call it. */
export const localRun = machineOnlyProcedure.use(async ({ ctx, next }) => {
	if (
		!ctx.isLocalCaller ||
		!ctx.runtime.anvilRuns ||
		process.platform === "win32"
	) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "Training runs require a local macOS or Linux host.",
		});
	}
	const result = await next({ ctx: { anvilRuns: ctx.runtime.anvilRuns } });
	if (!result.ok) throwTrainingError(result.error.cause);
	return result;
});

/** A stream needs it too: it runs after the middleware. */
export function throwTrainingError(error: unknown) {
	if (error instanceof TrainingError)
		throw new TRPCError({ code: error.code, message: error.message });
}
