import { boolean, number } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";

export default command({
	description: "Show or change the training limits of this host",
	options: {
		...runOptions,
		maxRunMinutes: number().int().min(1).desc("Longest time for one run"),
		maxQueuedRuns: number().int().min(1).desc("Most runs in the queue"),
		minFreeDiskGib: number().min(0).desc("Free disk space a new run needs"),
		stallMinutes: number()
			.int()
			.min(1)
			.desc("Stop a run after this time without progress"),
		keepAwake: boolean().desc(
			"Keep a Mac awake during runs. Turn it off with --no-keep-awake",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		const {
			maxRunMinutes,
			maxQueuedRuns,
			minFreeDiskGib,
			stallMinutes,
			keepAwake,
		} = options;
		if (options.ssh)
			return runOverSsh(
				options.ssh,
				[
					"limits",
					...toFlags({
						"max-run-minutes": maxRunMinutes,
						"max-queued-runs": maxQueuedRuns,
						"min-free-disk-gib": minFreeDiskGib,
						"stall-minutes": stallMinutes,
					}),
					...(keepAwake === undefined
						? []
						: [keepAwake ? "--keep-awake" : "--no-keep-awake"]),
				],
				options.dataDir,
			);
		const changes = {
			maxRunMinutes,
			maxQueuedRuns,
			minFreeDiskGiB: minFreeDiskGib,
			stallMinutes,
			keepAwake,
		};
		const { anvilRuns } = localRunClient(options.dataDir);
		const changed = Object.values(changes).some((value) => value !== undefined);
		return {
			data: changed
				? await anvilRuns.setLimits.mutate(changes)
				: await anvilRuns.limits.query(),
		};
	},
});
