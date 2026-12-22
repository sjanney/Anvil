import { boolean, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../../run/local";

const list = (value?: string) =>
	(value ?? "")
		.split(",")
		.map((item) => item.trim())
		.filter(Boolean);

export default command({
	description: "Report that a task is finished",
	args: [positional("id").required().desc("Task ID")],
	options: {
		dataDir: runOptions.dataDir,
		summary: string().required().desc("What you did"),
		checks: string().desc("Commands that you ran, and their results"),
		files: string().desc("Changed files, separated by commas"),
		runs: string().desc("Training run IDs, separated by commas"),
		allowUncommitted: boolean().desc("Leave uncommitted files on purpose"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => ({
		data: await localRunClient(options.dataDir).anvilTeams.reportDone.mutate({
			id: args.id as string,
			summary: options.summary,
			checks: options.checks,
			files: list(options.files),
			runIds: list(options.runs),
			allowUncommitted: options.allowUncommitted,
		}),
	}),
});
