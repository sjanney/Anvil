import { z } from "zod";

/** When Anvil sends an agent its one message during a run: at the first match. */
export const runAlertSchema = z
	.object({
		step: z.number().int().min(1).optional().describe("At this training step"),
		metric: z
			.string()
			.min(1)
			.max(100)
			.optional()
			.describe("Metric to compare with below or above, for example loss"),
		below: z.number().optional().describe("When the metric is this or lower"),
		above: z.number().optional().describe("When the metric is this or higher"),
		quietMinutes: z
			.number()
			.int()
			.min(1)
			.optional()
			.describe("When the run writes no new metrics for this many minutes"),
		timePercent: z
			.number()
			.int()
			.min(1)
			.max(99)
			.optional()
			.describe("When this much of its time limit is used, for example 80"),
	})
	.refine(
		({ metric, below, above }) =>
			(metric !== undefined) === (below !== undefined || above !== undefined),
		"Give a metric together with below or above.",
	)
	.refine(
		({ step, metric, quietMinutes, timePercent }) =>
			[step, metric, quietMinutes, timePercent].some(
				(value) => value !== undefined,
			),
		"Give at least one condition: step, metric, quietMinutes or timePercent.",
	);

export type RunAlert = z.infer<typeof runAlertSchema>;
