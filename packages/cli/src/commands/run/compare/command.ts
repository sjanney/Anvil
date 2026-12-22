import { CLIError, positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "Compare the final metrics of two runs",
	args: [
		positional("baseline").required().desc("Baseline run ID"),
		positional("candidate").required().desc("Candidate run ID"),
	],
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const ids = [args.baseline as string, args.candidate as string];
		if (options.ssh)
			return runOverSsh(options.ssh, ["compare", ...ids], options.dataDir);
		const client = localRunClient(options.dataDir);
		const [before, after] = await Promise.all(
			ids.map(async (id) => {
				const { artifacts } = await client.anvilRuns.get.query({ id });
				if (!artifacts.metrics)
					throw new CLIError(`Run ${id} did not save metrics.json`);
				return new Map(Object.entries(artifacts.metrics));
			}),
		);
		const names = new Set([
			...(before?.keys() ?? []),
			...(after?.keys() ?? []),
		]);
		return {
			data: [...names].map((metric) => {
				const baseline = before?.get(metric) ?? null;
				const candidate = after?.get(metric) ?? null;
				return {
					metric,
					baseline,
					candidate,
					delta:
						baseline === null || candidate === null
							? null
							: candidate - baseline,
				};
			}),
		};
	},
});
