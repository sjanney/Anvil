import type { ToolCall } from "@superset/chat/protocol";
import { toolCallCommand, unwrapShellCommand } from "../shellIntent";

const RUN_COMMAND =
	/(?:^|[\s;&|(])(?:\S*\/)?(?:anvil|paradev|superset)\s+run\s+(launch|starter|fine-tune|evaluate|again|resume|wait|get|logs|cancel|note)\b([^;&|\n]*)/;
const STARTS_RUN = new Set([
	"launch",
	"starter",
	"fine-tune",
	"fine_tune",
	"evaluate",
	"again",
	"resume",
]);
const RUN_ID =
	/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

export function outputText(item: ToolCall): string {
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

const PROPOSAL_ID = /anvilProposalId(?:"\s*:\s*"|=)([^"\s]+)/;

function anvilTool(item: ToolCall): string | undefined {
	const name = item.mcpServer?.tool ?? item.toolName.split("__").at(-1);
	return /^run_(?:launch|fine_tune|evaluate|again|resume|propose|get|logs|cancel|note)$/.exec(
		name ?? "",
	)?.[0];
}

function findRunId(text: string): { runId: string } | null {
	const runId = RUN_ID.exec(text)?.[0];
	return runId ? { runId: runId.toLowerCase() } : null;
}

/** The training run an `anvil run` command or tool launched or looked at, on this machine. */
export function anvilRunCall(item: ToolCall): { runId: string } | null {
	const tool = anvilTool(item);
	if (tool === "run_propose") return null;
	if (tool)
		return STARTS_RUN.has(tool.slice("run_".length))
			? launchedRun(item)
			: findRunId(JSON.stringify(item.rawInput ?? null));
	const command = toolCallCommand(item);
	if (!command) return null;
	const match = RUN_COMMAND.exec(unwrapShellCommand(command));
	if (!match) return null;
	const [, verb, rest = ""] = match;
	if (/--ssh\b/.test(rest)) return null;
	return verb && STARTS_RUN.has(verb) ? launchedRun(item) : findRunId(rest);
}

function launchedRun(item: ToolCall) {
	if (item.status !== "completed") return null;
	const output = outputText(item);
	return PROPOSAL_ID.test(output) ? null : findRunId(output);
}

const PROPOSAL_COMMAND =
	/(?:^|[\s;&|(])(?:\S*\/)?(?:anvil|paradev|superset)\s+run\s+(?:propose|starter|fine-tune)\b/;

export function anvilProposalCall(item: ToolCall): string | null {
	if (item.status !== "completed") return null;
	const command = toolCallCommand(item);
	const tool = anvilTool(item);
	const recognized =
		tool === "run_propose" ||
		tool === "run_fine_tune" ||
		(command && PROPOSAL_COMMAND.test(unwrapShellCommand(command)));
	if (!recognized) return null;
	const marker = PROPOSAL_ID.exec(outputText(item))?.[1];
	return marker ? (RUN_ID.exec(marker)?.[0]?.toLowerCase() ?? null) : null;
}

/** Whether the call started the run it shows, and did not only read it. */
export function launchesAnvilRun(item: ToolCall): boolean {
	const tool = anvilTool(item);
	if (tool)
		return ["run_launch", "run_fine_tune", "run_evaluate"].includes(tool);
	const command = toolCallCommand(item);
	const verb = command && RUN_COMMAND.exec(unwrapShellCommand(command))?.[1];
	return ["launch", "starter", "fine-tune", "evaluate"].includes(verb || "");
}
