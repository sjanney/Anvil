import { number, string } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { localRunClient, runOptions } from "../../local";
import { resolveRunTarget } from "../../target";

export default command({
	description: "Start an experiment with a goal and a budget",
	options: {
		dataDir: runOptions.dataDir,
		project: string().desc("Project name, path, or ID on this host"),
		goal: string().required().desc("What you want to achieve"),
		metric: string().desc(
			"Name of a number that each run reports: in metrics.json, a printed METRIC name=value or name: value line, or run_seconds. Not needed with --test-set",
		),
		direction: string()
			.enum("min", "max")
			.desc("min when a lower metric is better. Not needed with --test-set"),
		testSet: string().desc(
			"Saved test set that scores each run, such as 'math'. Use it in place of --metric",
		),
		target: number().desc("Metric value that meets the goal"),
		maxRuns: number().int().min(1).default(10).desc("Run budget"),
		maxMinutes: number()
			.int()
			.min(1)
			.default(360)
			.desc("Total training time budget"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		const { dataDir, project, ...input } = options;
		const client = localRunClient(dataDir);
		const data = await client.anvilRuns.experiments.start.mutate({
			...input,
			...(await resolveRunTarget(client, project)),
		});
		return { data, message: data.id };
	},
});
