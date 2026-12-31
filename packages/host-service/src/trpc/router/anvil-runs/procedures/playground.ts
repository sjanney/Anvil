import { TRPCError } from "@trpc/server";
import type { z } from "zod";
import type { AnvilRuns } from "../../../../runtime/anvil-runs/anvil-runs";
import {
	type ModelSource,
	playgroundInput,
} from "../../../../runtime/anvil-runs/local-model";
import { streamAnswer } from "../../../../runtime/anvil-runs/stream-answer";
import { localRun, throwTrainingError } from "../local-run";

type PlaygroundInput = z.output<typeof playgroundInput>;

async function readySource(runs: AnvilRuns, input: PlaygroundInput) {
	if (runs.hasLocalActive())
		throw new TRPCError({
			code: "CONFLICT",
			message:
				"A training run is active on this host. Wait for it to finish before generating text.",
		});
	return await runs.checkpoints.modelSource(input);
}

async function ask(
	runs: AnvilRuns,
	input: PlaygroundInput,
	source: ModelSource,
	signal?: AbortSignal,
	onText?: (text: string) => void,
) {
	const answer = await runs.playground.generate(
		input,
		source,
		signal,
		runs.pythonPath() ?? undefined,
		onText,
	);
	if (!answer)
		throw new TRPCError({
			code: "CONFLICT",
			message: "Another generation is active.",
		});
	return answer;
}

/** One question to a model. */
export const playgroundProcedures = {
	playground: localRun
		.input(playgroundInput)
		.mutation(async ({ ctx, input, signal }) =>
			ask(
				ctx.anvilRuns,
				input,
				await readySource(ctx.anvilRuns, input),
				signal,
			),
		),
	/** The same as `playground`, and gives the text while the model writes it. */
	playgroundStream: localRun
		.input(playgroundInput)
		.mutation(async ({ ctx, input }) => {
			const source = await readySource(ctx.anvilRuns, input);
			return streamAnswer(async (onText, signal) => {
				try {
					return await ask(ctx.anvilRuns, input, source, signal, onText);
				} catch (error) {
					// The stream runs after the middleware that does this for the others.
					throwTrainingError(error);
					throw error;
				}
			});
		}),
};
