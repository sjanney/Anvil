import { describe, expect, test } from "bun:test";
import type { ToolCall } from "@superset/chat/protocol";
import {
	anvilProposalCall,
	anvilRunCall,
	launchesAnvilRun,
} from "./anvilRunCall";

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

test("finds the approval ID returned by a starter that asks for review", () => {
	const item = bashCall(
		"anvil run starter --review",
		JSON.stringify({ anvilProposalId: RUN_ID, status: "pending" }),
	);
	expect(anvilProposalCall(item)).toBe(RUN_ID);
	expect(anvilRunCall(item)).toBeNull();
});

test("shows a run for a direct starter launch", () => {
	const item = bashCall("anvil run starter", JSON.stringify({ id: RUN_ID }));
	expect(anvilRunCall(item)).toEqual({ runId: RUN_ID });
	expect(anvilProposalCall(item)).toBeNull();
});

test("tells a tool launch from a tool proposal", () => {
	const call = (tool: string, output: unknown, rawInput: unknown = {}) =>
		bashCall("", JSON.stringify(output), {
			toolName: `mcp__anvil-training__${tool}`,
			rawInput: rawInput as ToolCall["rawInput"],
		});
	const launch = call("run_launch", { run: { id: RUN_ID } });
	expect(anvilRunCall(launch)).toEqual({ runId: RUN_ID });
	expect(anvilProposalCall(launch)).toBeNull();
	const proposal = call("run_propose", { anvilProposalId: RUN_ID });
	expect(anvilRunCall(proposal)).toBeNull();
	expect(anvilProposalCall(proposal)).toBe(RUN_ID);
	expect(anvilRunCall(call("run_get", {}, { id: RUN_ID }))).toEqual({
		runId: RUN_ID,
	});
});

test("shows an evaluation as a run, and a proposed fine-tune as a proposal", () => {
	const evaluation = bashCall("", JSON.stringify({ run: { id: RUN_ID } }), {
		toolName: "mcp__anvil__run_evaluate",
	});
	expect(anvilRunCall(evaluation)).toEqual({ runId: RUN_ID });
	expect(launchesAnvilRun(evaluation)).toBe(true);
	const proposal = bashCall("", JSON.stringify({ anvilProposalId: RUN_ID }), {
		toolName: "mcp__anvil__run_fine_tune",
	});
	expect(anvilProposalCall(proposal)).toBe(RUN_ID);
	expect(anvilRunCall(proposal)).toBeNull();
});

test("shows the run of a built-in fine-tune", () => {
	const command = bashCall(
		"anvil run fine-tune --model org/model --dataset data.jsonl",
		JSON.stringify({ id: RUN_ID }),
	);
	const tool = bashCall("", JSON.stringify({ run: { id: RUN_ID } }), {
		toolName: "mcp__anvil-training__run_fine_tune",
	});
	for (const item of [command, tool]) {
		expect(anvilRunCall(item)).toEqual({ runId: RUN_ID });
		expect(launchesAnvilRun(item)).toBe(true);
	}
});

test("a repeat shows the new run, not the original in its arguments", () => {
	const original = "11111111-1111-4111-8111-111111111111";
	const output = JSON.stringify({ run: { id: RUN_ID, parentRunId: original } });
	expect(anvilRunCall(bashCall(`anvil run again ${original}`, output))).toEqual(
		{ runId: RUN_ID },
	);
	const tool = bashCall("", output, {
		toolName: "mcp__anvil-training__run_again",
		rawInput: { id: original },
	});
	expect(anvilRunCall(tool)).toEqual({ runId: RUN_ID });
});
