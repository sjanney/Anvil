import { describe, expect, test } from "bun:test";
import type { ToolCall } from "@superset/chat/protocol";
import { anvilProposalCall, anvilRunCall } from "./anvilRunCall";

const RUN_ID = "0b6f2c1e-8a4d-4c3b-9e2f-7d1a5c9e3b40";

function bashCall(
	command: string,
	output: string,
	overrides: Partial<ToolCall> = {},
): ToolCall {
	return {
		id: "toolu_01",
		kind: "tool_call",
		startedAtMs: 1,
		completedAtMs: 2,
		title: command,
		toolKind: "execute",
		toolName: "Bash",
		status: "completed",
		content: [{ type: "terminal", command, output, exitCode: 0 }],
		rawInput: { command },
		...overrides,
	};
}

describe("anvilRunCall", () => {
	test("reads the new run id from what launch printed", () => {
		const item = bashCall(
			"anvil run launch configs/lora.json --project Furlong",
			JSON.stringify({ id: RUN_ID, status: "queued" }),
		);
		expect(anvilRunCall(item)).toEqual({ runId: RUN_ID });
	});

	test("waits for a launch to finish before it has a run", () => {
		const item = bashCall("anvil run launch spec.json", "", {
			status: "running",
		});
		expect(anvilRunCall(item)).toBeNull();
	});

	test("reads the run id from the arguments of get, logs and cancel", () => {
		for (const verb of ["get", "logs", "cancel"]) {
			expect(anvilRunCall(bashCall(`anvil run ${verb} ${RUN_ID}`, ""))).toEqual(
				{ runId: RUN_ID },
			);
		}
	});

	test("finds the command inside a shell wrapper and after cd", () => {
		const item = bashCall(
			`/bin/zsh -lc "cd ~/models && paradev run get ${RUN_ID}"`,
			"",
		);
		expect(anvilRunCall(item)).toEqual({ runId: RUN_ID });
	});

	test("skips runs on another machine", () => {
		const item = bashCall(`anvil run get ${RUN_ID} --ssh gpu-box`, "");
		expect(anvilRunCall(item)).toBeNull();
	});

	test("skips other commands", () => {
		expect(anvilRunCall(bashCall("anvil run list", RUN_ID))).toBeNull();
		expect(anvilRunCall(bashCall(`echo ${RUN_ID}`, RUN_ID))).toBeNull();
	});
});

test("finds the approval ID returned by the starter command", () => {
	const item = bashCall(
		"anvil run starter",
		JSON.stringify({ anvilProposalId: RUN_ID, status: "pending" }),
	);
	expect(anvilProposalCall(item)).toBe(RUN_ID);
});
