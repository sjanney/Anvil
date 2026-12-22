import { table } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions } from "../../run/local";

export default command({
	description: "List agent teams",
	options: { dataDir: runOptions.dataDir },
	skipMiddleware: true,
	sandbox: false,
	run: ({ options }) => localRunClient(options.dataDir).anvilTeams.list.query(),
	display: (data) =>
		table(
			(
				data as {
					id: string;
					name: string;
					status: string;
					done: number;
					tasks: number;
				}[]
			).map(({ id, name, status, done, tasks }) => ({
				id,
				name,
				status,
				done: `${done}/${tasks}`,
			})),
			["id", "name", "status", "done"],
			["TEAM ID", "NAME", "STATUS", "DONE"],
		),
});
