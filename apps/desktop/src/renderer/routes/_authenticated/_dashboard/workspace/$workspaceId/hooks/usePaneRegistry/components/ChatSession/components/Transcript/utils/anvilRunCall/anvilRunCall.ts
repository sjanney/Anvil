import type { ToolCall } from "@superset/chat/protocol";
import { toolCallCommand, unwrapShellCommand } from "../shellIntent";

const RUN_COMMAND =
	/(?:^|[\s;&|(])(?:\S*\/)?(?:anvil|paradev|superset)\s+run\s+(launch|get|logs|cancel)\b([^;&|\n]*)/;
const RUN_ID =
	/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

function outputText(item: ToolCall): string {
	const parts = item.content.map((content) =>
		content.type === "terminal"
			? content.output
			: content.type === "text"
				? content.text
				: "",
	);
	if (typeof item.rawOutput === "string") parts.push(item.rawOutput);
	return parts.join("\n");
}

/** The training run an `anvil run` command launched or looked at, on this machine. */
export function anvilRunCall(item: ToolCall): { runId: string } | null {
	const command = toolCallCommand(item);
	if (!command) return null;
	const match = RUN_COMMAND.exec(unwrapShellCommand(command));
	if (!match) return null;
	const [, verb, rest = ""] = match;
	if (/--ssh\b/.test(rest)) return null;
	if (verb !== "launch") {
		const runId = RUN_ID.exec(rest)?.[0];
		return runId ? { runId: runId.toLowerCase() } : null;
	}
	if (item.status !== "completed") return null;
	const runId = RUN_ID.exec(outputText(item))?.[0];
	return runId ? { runId: runId.toLowerCase() } : null;
}
