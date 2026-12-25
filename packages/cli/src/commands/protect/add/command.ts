import { registerSet } from "@anvil/referee";
import { CLIError, positional, string } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { asCLIError, protectedSets } from "../repository";

export default command({
	description:
		"Protect a test set. Anvil keeps fingerprints of its rows, not the rows",
	args: [
		positional("name").required().desc("Name of the set, such as exam"),
		positional("file")
			.required()
			.desc("File of test rows: .jsonl, .json, .csv, .tsv or .txt"),
	],
	options: {
		scorer: string().desc(
			"Shell command that scores a model on the set. It reads the file from ANVIL_PROTECTED_FILE",
		),
		metric: string().desc("Name of the score that the scorer prints"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		if (!!options.scorer !== !!options.metric)
			throw new CLIError("Pass --scorer and --metric together.");
		const { root, store } = await protectedSets();
		try {
			const data = registerSet(store, {
				root,
				name: args.name as string,
				file: args.file as string,
				scorer:
					options.scorer && options.metric
						? { command: options.scorer, metric: options.metric }
						: undefined,
			});
			return {
				data,
				message: `Protected ${data.rows} ${data.rows === 1 ? "row" : "rows"} of ${data.file} as ${data.name}. Runs whose data holds them are refused.`,
			};
		} catch (error) {
			asCLIError(error);
		}
	},
});
