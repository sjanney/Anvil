import { boolean, CLIError } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh, toFlags } from "../local";
import { setupFailure, waitForSetup } from "./wait-for-setup";

export default command({
	description:
		"Install the packages for fine-tuning in a Python that belongs to Anvil",
	options: {
		...runOptions,
		cancel: boolean().desc("Stop a setup that is running"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ options: { ssh, dataDir, cancel } }) => {
		if (ssh) return runOverSsh(ssh, ["setup", ...toFlags({ cancel })], dataDir);
		const { anvilRuns } = localRunClient(dataDir);
		if (cancel) return { data: await anvilRuns.cancelTrainingSetup.mutate() };
		const before = await anvilRuns.trainingSetup.query();
		if (before.isReady)
			return { data: before, message: "Training is already set up." };
		await anvilRuns.startTrainingSetup.mutate();
		const data = await waitForSetup(() => anvilRuns.trainingSetup.query());
		const failure = setupFailure(data);
		if (failure) throw new CLIError(...failure);
		return { data, message: "Training is set up." };
	},
});
