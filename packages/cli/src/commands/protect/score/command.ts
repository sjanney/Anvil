import { scoreSet } from "@anvil/referee";
import { isAgentMode, number, positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { asCLIError, protectedSets } from "../repository";

export default command({
	description:
		"Score a model on a protected set. Prints the score only, and counts the scoring",
	args: [positional("name").required().desc("Name of the set")],
	options: {
		timeout: number().int().min(1).default(30).desc("Most minutes"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options, signal }) => {
		const { root, store } = await protectedSets();
		try {
			const data = await scoreSet(store, {
				root,
				name: args.name as string,
				by: isAgentMode() ? "agent" : "terminal",
				timeoutMinutes: options.timeout ?? 30,
				signal,
			});
			if (data.score === null) process.exitCode = 1;
			return {
				data,
				message: [
					`${data.metric}: ${data.score ?? "none"}`,
					...data.notes,
				].join("\n"),
			};
		} catch (error) {
			asCLIError(error);
		}
	},
});
