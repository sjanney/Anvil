import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description: "List NVIDIA GPUs visible to the training scheduler",
	options: runOptions,
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options }) =>
		options.ssh
			? runOverSsh(options.ssh, ["devices"], options.dataDir)
			: localRunClient(options.dataDir).anvilRuns.devices.query(),
});
