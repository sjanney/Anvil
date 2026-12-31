import { providerIds } from "@anvil/core";
import { CLIError, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { parseRunSpec } from "../input";
import {
	localRunClient,
	machineOption,
	machinePlace,
	runLinkOptions,
	runLinks,
} from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description:
		"Prepare a training run for approval in Anvil without starting it",
	args: [
		positional("spec")
			.required()
			.desc("Inline run spec JSON, or '-' to read it from stdin"),
	],
	options: {
		...runLinkOptions,
		...machineOption,
		gpu: string().desc("GPU type to rent, from 'run places'. It costs money"),
		provider: string()
			.enum(...providerIds)
			.default("runpod")
			.desc("Who to rent the GPU from"),
		project: string().desc("Project name, path, or ID on this host"),
		dataDir: string().desc(
			"Anvil local data directory used by the desktop launcher",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const spec = parseRunSpec(
			args.spec === "-" ? await Bun.stdin.text() : String(args.spec),
		);
		if (options.gpu && options.machine)
			throw new CLIError("Choose --machine or --gpu, not both");
		const client = localRunClient(options.dataDir);
		const target = await resolveRunTarget(client, options.project);
		const data = await client.anvilRuns.propose.mutate({
			...target,
			spec,
			place: options.gpu
				? { kind: "provider", provider: options.provider, gpuType: options.gpu }
				: machinePlace(options.machine),
			...runLinks(options),
		});
		return { data, message: `anvilProposalId=${data.id}` };
	},
});
