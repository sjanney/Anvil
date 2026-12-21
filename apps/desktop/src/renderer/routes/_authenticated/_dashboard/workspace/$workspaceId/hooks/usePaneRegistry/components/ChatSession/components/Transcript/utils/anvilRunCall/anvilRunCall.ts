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
	else if (item.rawOutput && typeof item.rawOutput === "object")
		parts.push(JSON.stringify(item.rawOutput));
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

const PROPOSAL_COMMAND =
	/(?:^|[\s;&|(])(?:\S*\/)?(?:anvil|paradev|superset)\s+run\s+(?:propose|starter)\b/;

export function anvilProposalCall(item: ToolCall): string | null {
	if (item.status !== "completed") return null;
	const command = toolCallCommand(item);
	const recognized =
		item.mcpServer?.tool === "run_launch" ||
		item.toolName.endsWith("__run_launch") ||
		(command && PROPOSAL_COMMAND.test(unwrapShellCommand(command)));
	if (!recognized) return null;
	const marker = /anvilProposalId(?:"\s*:\s*"|=)([^"\s]+)/.exec(
		outputText(item),
	)?.[1];
	return marker ? (RUN_ID.exec(marker)?.[0]?.toLowerCase() ?? null) : null;
}
