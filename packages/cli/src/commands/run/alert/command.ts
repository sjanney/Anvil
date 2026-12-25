import { runAlertSchema } from "@anvil/core";
import { CLIError, number, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { callingAgent, localRunClient, runOptions } from "../local";

export default command({
	description: "Ask for one message during a run, at the first condition met",
	args: [positional("id").required().desc("Run ID")],
	options: {
		dataDir: runOptions.dataDir,
		step: number().int().min(1).desc("At this training step"),
		metric: string().desc("Metric to compare with --below or --above"),
		below: number().desc("When the metric is this or lower"),
		above: number().desc("When the metric is this or higher"),
		quietMinutes: number()
			.int()
			.min(1)
			.desc("When the run writes no new metrics for this long"),
		timePercent: number()
			.int()
			.min(1)
			.max(99)
			.desc("When this much of the time limit is used"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options: { dataDir, ...conditions } }) => {
		const alert = runAlertSchema.safeParse(conditions);
		if (!alert.success)
			throw new CLIError(
				alert.error.issues[0]?.message ?? "Give at least one condition",
			);
		const data = await localRunClient(dataDir).anvilRuns.alert.mutate({
			id: args.id as string,
			alert: alert.data,
			...callingAgent(),
		});
		return { data, message: data.message };
	},
});
