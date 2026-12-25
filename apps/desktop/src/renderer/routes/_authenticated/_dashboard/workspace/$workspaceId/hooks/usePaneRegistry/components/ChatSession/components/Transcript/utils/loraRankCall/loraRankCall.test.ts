import { expect, test } from "bun:test";
import type { ToolCall } from "@superset/chat/protocol";
import { loraRankCall } from "./loraRankCall";

const answer = { anvilCard: "lora-rank", model: "org/tiny-1.5", rank: 8 };

function call(overrides: Partial<ToolCall>, output: string): ToolCall {
	return {
		id: "toolu_01",
		kind: "tool_call",
		startedAtMs: 1,
		completedAtMs: 2,
		title: "",
		toolKind: "other",
		toolName: "mcp__anvil-training__lora_rank_card",
		status: "completed",
		content: [{ type: "text", text: output }],
		rawInput: {},
		...overrides,
	};
}

const bash = (command: string): Partial<ToolCall> => ({
	toolName: "Bash",
	toolKind: "execute",
	rawInput: { command },
});

test("reads the card from the tool, the command, and an answer inside JSON", () => {
	const card = { model: "org/tiny-1.5", rank: 8 };
	const text = JSON.stringify(answer);
	expect(loraRankCall(call({}, text))).toEqual(card);
	expect(loraRankCall(call({}, JSON.stringify({ text })))).toEqual(card);
	expect(
		loraRankCall(
			call(
				bash("anvil run lora-rank org/tiny-1.5"),
				JSON.stringify(answer, null, 2),
			),
		),
	).toEqual(card);
});

test("other commands, other machines and failed calls make no card", () => {
	const text = JSON.stringify(answer);
	for (const item of [
		call(bash("cat notes.json"), text),
		call(bash("anvil run lora-rank org/tiny-1.5 --ssh box"), text),
		call({ status: "failed" }, text),
		call({}, "The model is not on this machine."),
	])
		expect(loraRankCall(item)).toBeNull();
});
