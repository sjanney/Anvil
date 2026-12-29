import type {
	TeamDetails,
	TeamSummary,
	TeamTask,
} from "renderer/routes/_authenticated/_dashboard/training/teams/types";
import { DEMO_WORKSPACE_ID, demoRunId } from "./fixtures";
import type { DemoData } from "./store";

const MINUTE = 60_000;

const id = (index: number) =>
	`00000000-0000-4000-b000-${String(index).padStart(12, "0")}`;

function task(
	teamId: string,
	position: number,
	key: string,
	title: string,
	rest: Partial<TeamTask>,
): TeamTask {
	return {
		id: id(position + 10),
		teamId,
		position,
		key,
		title,
		instructions: title,
		dependsOn: [],
		place: "own",
		agent: "claude",
		model: null,
		effort: null,
		status: "waiting",
		workspaceId: null,
		branch: null,
		terminalId: null,
		chatSessionId: null,
		agentSessionId: null,
		followUp: null,
		report: null,
		reason: null,
		remindedAt: null,
		leadToldIdle: false,
		startedAt: null,
		finishedAt: null,
		workerState: null,
		waitReason: null,
		...rest,
	};
}

export function makeDemoTeams(now: number): TeamDetails[] {
	const [support, tokenizer] = [id(1), id(2)];
	const worker = (key: string) => ({
		workspaceId: DEMO_WORKSPACE_ID,
		terminalId: `demo-${key}`,
		branch: `support-assistant-${key}`,
	});
	const team = {
		projectId: "support",
		workspaceId: DEMO_WORKSPACE_ID,
		maxWorkers: 3,
		conclusion: null,
		finishedAt: null,
		lead: {
			workspaceId: DEMO_WORKSPACE_ID,
			terminalId: "demo-lead",
			chatSessionId: null,
		},
	};
	return [
		{
			...team,
			id: support,
			name: "Support assistant",
			goal: "Beat the base model on the support questions, with a held-out evaluation.",
			status: "active",
			createdAt: now - 42 * MINUTE,
			tasks: [
				task(support, 0, "data", "Clean the support tickets", {
					...worker("data"),
					status: "done",
					startedAt: now - 41 * MINUTE,
					finishedAt: now - 28 * MINUTE,
					report: {
						summary:
							"Removed 212 duplicates and 38 empty answers. The split has 2,160 training and 240 validation rows.",
						files: ["data/train.jsonl", "data/validation.jsonl"],
						checks: "python scripts/check_data.py: no overlap between splits",
						runIds: [],
					},
				}),
				task(support, 1, "train", "Fine-tune with two ranks", {
					...worker("train"),
					status: "running",
					workerState: "working",
					dependsOn: ["data"],
					startedAt: now - 27 * MINUTE,
				}),
				task(support, 2, "eval", "Write the held-out evaluation", {
					...worker("eval"),
					status: "blocked",
					agent: "codex",
					dependsOn: ["data"],
					startedAt: now - 26 * MINUTE,
					reason:
						"Some answers have more than one correct form.\n\nNeeds: Exact match, or a judge model?",
				}),
				task(support, 3, "review", "Compare the results", {
					dependsOn: ["train", "eval"],
					waitReason: "dependencies",
				}),
			],
		},
		{
			...team,
			id: tokenizer,
			name: "Tokenizer study",
			goal: "Find out if a smaller vocabulary hurts the character model.",
			status: "finished",
			conclusion: "A vocabulary of 4,000 gives the same loss as 8,000.",
			createdAt: now - 26 * 60 * MINUTE,
			finishedAt: now - 24 * 60 * MINUTE,
			tasks: [
				task(tokenizer, 10, "sweep", "Train three vocabulary sizes", {
					...worker("sweep"),
					status: "done",
					startedAt: now - 26 * 60 * MINUTE,
					finishedAt: now - 24 * 60 * MINUTE,
					report: {
						summary: "Trained three sizes with two seeds each.",
						files: [],
						runIds: [demoRunId("rank-16")],
					},
				}),
			],
		},
	];
}

function summary({ tasks, lead: _, ...team }: TeamDetails): TeamSummary {
	const count = (...statuses: TeamTask["status"][]) =>
		tasks.filter(({ status }) => statuses.includes(status)).length;
	return {
		...team,
		tasks: tasks.length,
		done: count("done"),
		running: count("starting", "running"),
		needsAnswer: count("blocked", "failed"),
		waitingTasks:
			team.status === "active"
				? tasks.filter(
						({ status }) => status === "blocked" || status === "failed",
					)
				: [],
	};
}

const isEnded = ({ status }: TeamTask) =>
	status === "done" || status === "failed" || status === "canceled";

export function respondToTeams(
	path: string,
	input: Record<string, unknown>,
	{ teams }: DemoData,
	update: (apply: (demo: DemoData) => DemoData) => void,
) {
	if (path === "anvilTeams.list") return teams.map(summary);
	if (path === "anvilTeams.get")
		return teams.find((team) => team.id === input.id) ?? null;
	if (path === "anvilTeams.continueTask") {
		update((demo) => ({
			...demo,
			teams: demo.teams.map((team) => ({
				...team,
				tasks: team.tasks.map((entry) =>
					entry.id === input.id
						? {
								...entry,
								status: "running" as const,
								workerState: "working" as const,
								reason: null,
								finishedAt: null,
							}
						: entry,
				),
			})),
		}));
		return null;
	}
	const stopsTeam = path === "anvilTeams.stop";
	const now = Date.now();
	update((demo) => ({
		...demo,
		teams: demo.teams.map((team) => {
			const stops = stopsTeam && team.id === input.id;
			return {
				...team,
				...(stops && { status: "stopped" as const, finishedAt: now }),
				tasks: team.tasks.map((entry) =>
					(stops || entry.id === input.id) && !isEnded(entry)
						? {
								...entry,
								status: "canceled" as const,
								waitReason: null,
								finishedAt: now,
							}
						: entry,
				),
			};
		}),
	}));
	return null;
}
