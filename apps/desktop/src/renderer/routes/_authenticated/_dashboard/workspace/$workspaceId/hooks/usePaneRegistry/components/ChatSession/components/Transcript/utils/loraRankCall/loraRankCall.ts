import type { ToolCall } from "@superset/chat/protocol";
import { outputText } from "../anvilRunCall/anvilRunCall";
import { toolCallCommand, unwrapShellCommand } from "../shellIntent";

const COMMAND =
	/(?:^|[\s;&|(])(?:\S*\/)?(?:anvil|paradev|superset)\s+run\s+lora-rank\b(?![^;&|\n]*--ssh\b)/;
/** The start of the answer. The quotes are escaped when it is inside other JSON. */
const ANSWER =
	/\\*"anvilCard\\*"\s*:\s*\\*"lora-rank\\*"\s*,\s*\\*"model\\*"\s*:\s*\\*"([\w./-]+)\\*"\s*,\s*\\*"rank\\*"\s*:\s*(\d{1,3})\b/;

/** The rank card that an `anvil run lora-rank` command or the tool asked for. */
export function loraRankCall(
	item: ToolCall,
): { model: string; rank: number } | null {
	if (item.status !== "completed") return null;
	const tool = item.mcpServer?.tool ?? item.toolName.split("__").at(-1);
	if (tool !== "lora_rank_card") {
		const command = toolCallCommand(item);
		if (!command || !COMMAND.test(unwrapShellCommand(command))) return null;
	}
	const [, model, digits] = ANSWER.exec(outputText(item)) ?? [];
	const rank = Number(digits);
	return model && rank >= 1 && rank <= 256 ? { model, rank } : null;
}
