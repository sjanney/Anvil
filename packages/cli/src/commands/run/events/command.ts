import { number } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "Read durable training automation events",
	options: {
		...runOptions,
		after: number().int().min(0).desc("Read newer events after this event ID"),
		limit: number().int().min(1).max(100).default(25),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		if (options.ssh)
			return runOverSsh(
				options.ssh,
				[
					"events",
					`--limit=${options.limit}`,
					...(options.after === undefined ? [] : [`--after=${options.after}`]),
				],
				options.dataDir,
			);
		return localRunClient(options.dataDir).anvilRuns.events.query({
			after: options.after,
			limit: options.limit,
		});
	},
});
