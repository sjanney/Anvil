import { describe, expect, test } from "bun:test";
import type { TurnGroup } from "@superset/chat/core";
import type { ToolCall } from "@superset/chat/protocol";
import { anvilRunComparisons } from "../anvilRunComparisons";
import { anvilRunCardOwners } from "./anvilRunCardOwners";

const RUN_ID = "0b6f2c1e-8a4d-4c3b-9e2f-7d1a5c9e3b40";

function bashCall(id: string, command: string, output: string): ToolCall {
	return {
		id,
		kind: "tool_call",
		startedAtMs: 1,
		completedAtMs: 2,
		title: command,
		toolKind: "execute",
		toolName: "Bash",
		status: "completed",
		content: [{ type: "terminal", command, output, exitCode: 0 }],
		rawInput: { command },
	};
}

describe("anvilRunCardOwners", () => {
	test("gives each run to the first call that shows it", () => {
		const group: TurnGroup = {
			turnId: "t1",
			turn: { id: "t1", status: "completed", startedAtMs: 1 },
			entries: [
				{
					kind: "item",
					item: bashCall(
						"launch",
						"anvil run launch run.json",
						JSON.stringify({ id: RUN_ID }),
					),
				},
				{
					kind: "item",
					item: bashCall("get", `anvil run get ${RUN_ID}`, "{}"),
				},
			],
		};
		expect(anvilRunCardOwners([group])).toEqual(new Map([[RUN_ID, "launch"]]));
	});

	test("finds runs inside a group of tool calls and offers to compare them", () => {
		const other = RUN_ID.replace("0b6f", "1c7a");
		const group: TurnGroup = {
			turnId: "t1",
			turn: { id: "t1", status: "completed", startedAtMs: 1 },
			entries: [
				{
					kind: "tool_run",
					items: [
						bashCall("one", `anvil run get ${RUN_ID}`, "{}"),
						bashCall("ls", "ls", ""),
						bashCall("two", `anvil run get ${other}`, "{}"),
					],
				},
			],
		};
		const owners = anvilRunCardOwners([group]);
		expect(owners).toEqual(
			new Map([
				[RUN_ID, "one"],
				[other, "two"],
			]),
		);
		expect(anvilRunComparisons([group], owners)).toEqual(
			new Map([["two", [RUN_ID, other]]]),
		);
	});
});
