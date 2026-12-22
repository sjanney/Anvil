import { runSpecSchema } from "@anvil/core";
import { CLIError, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runLinkOptions, runLinks } from "../local";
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
		project: string().desc("Project name, path, or ID on this host"),
		dataDir: string().desc(
			"Anvil local data directory used by the desktop launcher",
		),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		let spec: unknown;
		try {
			spec = JSON.parse(
				args.spec === "-" ? await Bun.stdin.text() : String(args.spec),
			);
		} catch {
			throw new CLIError("The run spec is not valid JSON");
		}
		const parsed = runSpecSchema.safeParse(spec);
		if (!parsed.success)
			throw new CLIError("The run spec is invalid", parsed.error.message);
		const client = localRunClient(options.dataDir);
		const target = await resolveRunTarget(client, options.project);
		const data = await client.anvilRuns.propose.mutate({
			...target,
			spec: parsed.data,
			...runLinks(options),
		});
		return { data, message: `anvilProposalId=${data.id}` };
	},
});
