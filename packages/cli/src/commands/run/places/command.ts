import { command } from "../../../lib/command";
import { localRunClient, readPlaces, runOptions, runOverSsh } from "../local";

export default command({
	description:
		"List the machines and paid GPUs that a run can train on, with prices",
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) => {
		if (options.ssh)
			return runOverSsh(options.ssh, ["places"], options.dataDir);
		return { data: await readPlaces(localRunClient(options.dataDir)) };
	},
});
