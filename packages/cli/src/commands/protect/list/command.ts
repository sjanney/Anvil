import { summary } from "@anvil/referee";
import { command } from "../../../lib/command";
import { protectedSets } from "../repository";

export default command({
	description: "List the protected test sets of this repository",
	skipMiddleware: true,
	sandbox: false,
	run: async () => {
		const { root, store } = await protectedSets();
		const data = store.list().map((set) => summary(root, set));
		return {
			data,
			message:
				data.length === 0
					? "No test set is protected."
					: data
							.map(
								(set) =>
									`${set.name}  ${set.file}  ${set.rows} rows  scored ${set.scorings} ${set.scorings === 1 ? "time" : "times"}${set.fileChanged ? "  file changed" : ""}${set.scorerChanged ? "  scorer changed" : ""}`,
							)
							.join("\n"),
		};
	},
});
