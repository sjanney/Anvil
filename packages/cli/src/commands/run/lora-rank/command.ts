import { DEFAULT_LORA_RANK, loraRankAnswer } from "@anvil/core";
import { number, positional } from "@superset/cli-framework";
import { command } from "../../../lib/command";
import { localRunClient, runOptions, runOverSsh } from "../local";

export default command({
	description:
		"Show what each LoRA rank trains in a model on this machine. A chat in Anvil draws it as a card",
	args: [positional("model").required().desc("Hugging Face model ID")],
	options: {
		...runOptions,
		rank: number()
			.int()
			.min(1)
			.max(256)
			.default(DEFAULT_LORA_RANK)
			.desc("Rank to suggest"),
	},
	skipMiddleware: true,
	sandbox: false,
	run: async ({ args, options }) => {
		const model = args.model as string;
		if (options.ssh)
			return runOverSsh(
				options.ssh,
				["lora-rank", model, "--rank", String(options.rank)],
				options.dataDir,
			);
		const shape = await localRunClient(
			options.dataDir,
		).anvilRuns.loraShape.query({ id: model });
		return { data: loraRankAnswer(model, shape, options.rank) };
	},
});
