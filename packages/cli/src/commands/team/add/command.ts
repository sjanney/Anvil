import { teamTaskInputSchema } from "@anvil/core";
import { positional } from "@superset/cli-framework";
import { z } from "zod";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../../run/local";
import { readPlan } from "../plan";

export default command({
	description: "Add tasks to a team from a JSON list",
	args: [
		positional("id").required().desc("Team ID"),
		positional("tasks")
			.required()
			.desc("Path to a JSON list of tasks, or - to read stdin"),
	],
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilTeams.addTasks.mutate({
			id: args.id as string,
			tasks: await readPlan(
				args.tasks as string,
				z.array(teamTaskInputSchema).min(1),
			),
		}),
	}),
});
