import { expect, test } from "bun:test";
import { deliverToAgent } from "./notify-agent";

const agent = {
	terminalId: "terminal",
	workspaceId: "workspace",
	agentId: "claude" as const,
	startedAt: 1,
	lastEventAt: 1,
	lastEventType: "Stop",
};

test("waits for the end of the agent's turn", async () => {
	let reads = 0;
	let sent = 0;
	const delivered = await deliverToAgent({
		expected: agent,
		getAgent: () => ({
			...agent,
			lastEventType: ++reads < 3 ? "Start" : "Stop",
		}),
		send: async () => void sent++,
		pollMs: 1,
	});
	expect({ delivered, sent, reads }).toEqual({
		delivered: true,
		sent: 1,
		reads: 3,
	});
});

test("never writes to a terminal that another agent uses now", async () => {
	const send = async () => {
		throw new Error("sent to the wrong agent");
	};
	const expected = agent;
	const later = { ...agent, startedAt: 2 };
	expect(await deliverToAgent({ expected, getAgent: () => later, send })).toBe(
		false,
	);
	expect(
		await deliverToAgent({ expected, getAgent: () => undefined, send }),
	).toBe(false);
});
