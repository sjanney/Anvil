import { table } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { localRunClient, runOptions } from "../../local";

export default command({
	description: "List training experiments",
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) =>
		localRunClient(options.dataDir).anvilRuns.experiments.list.query({}),
	display: (data) =>
		table(
			data as Record<string, unknown>[],
			["id", "goal", "metric", "status"],
			["EXPERIMENT ID", "GOAL", "METRIC", "STATUS"],
		),
});
