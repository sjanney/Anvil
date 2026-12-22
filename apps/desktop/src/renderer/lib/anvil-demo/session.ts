import type {
	SessionClient,
	SessionSubscribeOptions,
} from "@superset/chat/client";
import type {
	DurableEvent,
	Envelope,
	Item,
	SessionState,
	UserContent,
} from "@superset/chat/protocol";
import { DEMO_TURNS, DEMO_WORKSPACE_NAME, demoRunId } from "./fixtures";

export function createDemoSessionClient(
	sessionId: string,
	now: number,
): SessionClient {
	const subscribers = new Set<SessionSubscribeOptions>();
	type RecordedEnvelope = Extract<Envelope, { event: DurableEvent }>;
	const events: RecordedEnvelope[] = [];
	let session: SessionState = {
		harness: "claude",
		title: DEMO_WORKSPACE_NAME,
		status: "idle",
		modelId: "sonnet",
		modeId: "default",
		availableModes: [
			{ id: "default", label: "Default" },
			{ id: "plan", label: "Plan" },
		],
	};
	const publish = (event: DurableEvent, ts: number) => {
		const envelope: RecordedEnvelope = {
			v: 1,
			sessionId,
			ts,
			cursor: { epoch: sessionId, seq: events.length + 1 },
			event,
		};
		events.push(envelope);
		for (const subscriber of subscribers) subscriber.onEnvelope(envelope);
	};
	const turn = (
		content: UserContent[],
		reply: string,
		runs: readonly string[],
		start: number,
		clientId: string = crypto.randomUUID(),
	) => {
		const turnId = crypto.randomUUID();
		const itemId = crypto.randomUUID();
		const item = (entry: Item) =>
			publish(
				{ type: "item", turnId, item: entry },
				entry.startedAtMs ?? start,
			);
		publish(
			{
				type: "turn",
				turn: {
					id: turnId,
					status: "completed",
					startedAtMs: start,
					completedAtMs: start + 4000,
					usage: {
						inputTokens: 2240,
						cachedInputTokens: 1600,
						outputTokens: 384,
					},
					sessionUsage: { contextUsed: 14_602, contextSize: 200_000 },
				},
			},
			start,
		);
		item({
			id: itemId,
			kind: "user_message",
			content,
			clientId,
			startedAtMs: start,
			completedAtMs: start,
		});
		for (const [index, id] of runs.entries()) {
			item({
				id: crypto.randomUUID(),
				kind: "tool_call",
				title: "Read training run",
				toolKind: "execute",
				toolName: "Bash",
				status: "completed",
				rawInput: { command: `anvil run get ${demoRunId(id)}` },
				content: [],
				startedAtMs: start + 500 + index * 100,
				completedAtMs: start + 600 + index * 100,
			});
		}
		item({
			id: crypto.randomUUID(),
			kind: "agent_message",
			text: reply,
			startedAtMs: start + 3500,
			completedAtMs: start + 4000,
		});
		return itemId;
	};
	const first = now - DEMO_TURNS.length * 5 * 60_000;
	publish({ type: "session", session }, first);
	for (const [index, { prompt, reply, runs }] of DEMO_TURNS.entries()) {
		turn(
			[{ type: "text", text: prompt }],
			reply,
			runs,
			first + index * 5 * 60_000,
		);
	}
	const cursor = () => ({ epoch: sessionId, seq: events.length });
	const noop = async () => {};
	return {
		sessionId,
		getSession: async () => ({ live: true, session: null, cursor: cursor() }),
		getItems: async () => ({
			ok: true,
			envelopes: [...events],
			nextBefore: null,
		}),
		getOutline: async () => {
			throw new Error("Demo uses a full transcript.");
		},
		getItemBodies: async () => ({ ok: true, items: [] }),
		getTurnChanges: async () => "unsupported",
		undoTurnFiles: async () => "unsupported",
		prompt: async ({ content, clientId }) => {
			const itemId = turn(
				content,
				"For this benchmark, run the same prompts at the same concurrency and compare **p95 latency**, **throughput**, **peak VRAM**, and **exact match**. The rank-16 run is the candidate to beat.",
				["rank-16", "adapter-eval"],
				Date.now(),
				clientId,
			);
			return { itemId, queued: false };
		},
		removeQueuedPrompt: noop,
		steerQueuedPrompt: noop,
		updateQueuedPrompt: noop,
		resumeQueue: noop,
		cancelTurn: noop,
		stopBackgroundTask: async () => false,
		steerSubagent: async () => "unsupported",
		backgroundSubagent: async () => "unsupported",
		respondToApproval: noop,
		respondToUsageLimit: noop,
		setMode: async (modeId) => {
			session = { ...session, modeId };
			publish({ type: "session", session }, Date.now());
		},
		setConfigOption: noop,
		subscribe: (options) => {
			subscribers.add(options);
			queueMicrotask(() => {
				if (subscribers.has(options)) options.onStatusChange?.("open");
			});
			return {
				cursor,
				close: () => {
					subscribers.delete(options);
				},
			};
		},
		close: () => subscribers.clear(),
	};
}
