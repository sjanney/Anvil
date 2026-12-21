import { readFile } from "node:fs/promises";
import { runSpecSchema } from "@anvil/core";
import { CLIError, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";
import { resolveRunTarget } from "../target";

export default command({
	description: "Queue a training run from a JSON spec",
	args: [positional("spec").required().desc("Path to a run spec JSON file")],
	options: {
		...runOptions,
		project: string().desc("Project name, path, or ID on this host"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const raw =
			args.spec === "-"
				? await Bun.stdin.text()
				: await readFile(args.spec as string, "utf8");
		let spec: unknown;
		try {
			spec = JSON.parse(raw);
		} catch {
			throw new CLIError("The run spec is not valid JSON");
		}
		const parsed = runSpecSchema.safeParse(spec);
		if (!parsed.success) {
			throw new CLIError(
				parsed.error.issues
					.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
					.join("\n"),
			);
		}
		if (options.ssh) {
			const project = options.project ? [`--project=${options.project}`] : [];
			return runOverSsh(
				options.ssh,
				["launch", "-", ...project],
				options.dataDir,
				JSON.stringify(parsed.data),
			);
		}
		const client = localRunClient(options.dataDir);
		const target = await resolveRunTarget(client, options.project);
		const data = await client.anvilRuns.launch.mutate({
			...target,
			spec: parsed.data,
		});
		return { data, message: data ? `${data.id} (${data.status})` : undefined };
	},
});
