import { CLIError, number, positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { briefRun, waitForRun } from "../brief";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";

export default command({
	description: "Wait until a run ends, then show it",
	args: [positional("id").required().desc("Run ID")],
	options: {
		...runOptions,
		timeout: number().int().min(1).desc("Most minutes to wait"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options: { ssh, dataDir, timeout } }) => {
		const id = args.id as string;
		if (ssh)
			return runOverSsh(ssh, ["wait", id, ...toFlags({ timeout })], dataDir);
		const { run, ended } = await waitForRun(
			// A restarted host has a new address, so find it each time.
			async () => localRunClient(dataDir).anvilRuns.get.query({ id }),
			{ timeoutMs: timeout && timeout * 60_000 },
		);
		if (!ended)
			throw new CLIError(
				`The run is still ${run.status} after ${timeout} minutes`,
				`Wait again with: anvil run wait ${id}`,
			);
		return { data: briefRun(run), message: `${run.id} (${run.status})` };
	},
});
