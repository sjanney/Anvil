import { teamInputSchema } from "@anvil/core";
import { positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { callingAgent, localRunClient, runOptions } from "../../run/local";
import { resolveRunTarget } from "../../run/target";
import { readPlan } from "../plan";

export default command({
	description: "Start a team of worker agents from a JSON plan",
	args: [
		positional("plan")
			.required()
			.desc("Path to a plan JSON file, or - to read stdin"),
	],
	options: {
		dataDir: runOptions.dataDir,
		project: string().desc("Project name, path, or ID on this host"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const plan = await readPlan(args.plan as string, teamInputSchema);
		const client = localRunClient(options.dataDir);
		const data = await client.anvilTeams.start.mutate({
			...plan,
			...(await resolveRunTarget(client, options.project)),
			...callingAgent(),
		});
		return { data, message: data.id };
	},
});
