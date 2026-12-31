import { positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { parseRunSpec, readInput } from "../input";
import {
	localRunClient,
	machineOption,
	machinePlace,
	runLinkOptions,
	runLinks,
	runOptions,
	runOverSsh,
	startedMessage,
	toFlags,
} from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description: "Queue a training run from a JSON spec",
	args: [positional("spec").required().desc("Path to a run spec JSON file")],
	options: {
		...runOptions,
		...runLinkOptions,
		...machineOption,
		project: string().desc("Project name, path, or ID on this host"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const spec = parseRunSpec(await readInput(args.spec as string));
		if (options.ssh) {
			return runOverSsh(
				options.ssh,
				[
					"launch",
					"-",
					...toFlags({
						project: options.project,
						experiment: options.experiment,
						hypothesis: options.hypothesis,
						machine: options.machine,
					}),
				],
				options.dataDir,
				JSON.stringify(spec),
			);
		}
		const client = localRunClient(options.dataDir);
		const target = await resolveRunTarget(client, options.project);
		const data = await client.anvilRuns.launch.mutate({
			...target,
			spec,
			place: machinePlace(options.machine),
			...runLinks(options),
		});
		return { data, message: startedMessage(data) };
	},
});
