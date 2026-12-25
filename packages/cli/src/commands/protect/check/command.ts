import { checkData, leakText } from "@anvil/referee";
import { isAgentMode, positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { asCLIError, protectedSets } from "../repository";

export default command({
	description:
		"Look for rows of protected test sets in data files. A person in a terminal sees the rows",
	args: [
		positional("paths").required().variadic().desc("Data files or folders"),
	],
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args }) => {
		const { root, store } = await protectedSets();
		// An agent, or output that goes to a file, gets line numbers only.
		const showRows = !!process.stdout.isTTY && !isAgentMode();
		try {
			const data = checkData(store, {
				root,
				paths: args.paths as string[],
				showRows,
			});
			if (data.some((report) => report.same.length > 0)) process.exitCode = 1;
			const rows = data.flatMap(({ file, same, near }) =>
				[...same, ...near].map(
					(match) =>
						`${file}:${match.line} ${match.kind === "same" ? "same as" : "like"} ${match.set}: ${match.row}`,
				),
			);
			return {
				data,
				message:
					data.length === 0
						? "No row of a protected test set was found."
						: [leakText(data), ...(showRows ? ["", ...rows] : [])].join("\n"),
			};
		} catch (error) {
			asCLIError(error);
		}
	},
});
