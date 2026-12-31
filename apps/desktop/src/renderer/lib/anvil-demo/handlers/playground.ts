import type { RunHandlers } from "./handler";

const WORD_MS = 25;

/** An answer that appears word by word, as a real one does. */
async function* writeAnswer(isCheckpoint: boolean) {
	const text = isCheckpoint
		? "The benchmark holds prompts, output length, and concurrency fixed. After a warm-up, record p50 and p95 latency alongside tokens per second and peak VRAM."
		: "Warm up the model, use an identical prompt set, and record median and 95th-percentile latency. Check output quality before interpreting a speedup.";
	for (const word of text.split(/(?<= )/)) {
		await new Promise((resolve) => setTimeout(resolve, WORD_MS));
		yield { type: "text", text: word };
	}
	yield { type: "answer", answer: { text, cut: false, leftOut: 0 } };
}

export const playgroundHandlers: RunHandlers = {
	playgroundStream: ({ checkpointRunId }) =>
		writeAnswer(checkpointRunId !== undefined),
};
