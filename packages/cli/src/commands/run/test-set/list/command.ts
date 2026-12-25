import { table } from "@superset/cli-framework";
import { command } from "../../../../lib/command";
import { localRunClient, runOptions } from "../../local";

export default command({
	description: "List saved test sets and their versions",
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) =>
		localRunClient(options.dataDir).anvilRuns.testSets.list.query(),
	display: (data) =>
		table(
			data as Record<string, unknown>[],
			["name", "version", "count", "scoring"],
			["NAME", "VERSION", "EXAMPLES", "SCORING"],
		),
});
