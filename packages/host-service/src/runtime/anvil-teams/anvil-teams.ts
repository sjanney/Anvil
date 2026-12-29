import { randomUUID } from "node:crypto";
import {
	type TeamInput,
	type TeamTaskInput,
	type TeamTaskReport,
	type TeamTaskStatus,
	taskGraphError,
} from "@anvil/core";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, notInArray } from "drizzle-orm";
import {
	anvilTeams,
	anvilTeamTasks,
	anvilTrainingRuns,
	type HostDb,
	workspaces,
} from "../../db";
import type { TerminalAgentBinding } from "../../terminal-agents/types";
import type { AgentOutbox } from "../anvil-runs/notify-agent";
import {
	followUpText,
	leadNotice,
	reminderText,
	saidBy,
	teamStoppedText,
	workerPrompt,
} from "./messages";
import type { Worker, WorkerHost, WorkerState } from "./types";

const POLL_MS = 5000;
/** A host or agent that restarts has this long to come back. */
const GONE_MS = 60_000;
const IDLE_MS = 15_000;
const MAX_TASKS = 50;
const MAX_HOST_WORKERS = 8;
const LISTED_TEAMS = 50;
const GB = 1024 ** 3;
const MIN_FREE_BYTES = 10 * GB;
/** A new workspace keeps growing while its setup installs packages. */
const SETUP_BYTES = 6 * GB;
const SETUP_MS = 10 * 60 * 1000;

type Team = typeof anvilTeams.$inferSelect;
type Task = typeof anvilTeamTasks.$inferSelect;
export type WaitReason = "dependencies" | "worker_limit" | "disk_low";

const ACTIVE: TeamTaskStatus[] = ["starting", "running"];
const ENDED: TeamTaskStatus[] = ["done", "failed", "canceled"];

const refuse = (
	message: string,
	code:
		| "PRECONDITION_FAILED"
		| "NOT_FOUND"
		| "BAD_REQUEST" = "PRECONDITION_FAILED",
) => new TRPCError({ code, message });

const workerOf = (task: Task): Worker | undefined =>
	task.terminalId && task.workspaceId
		? {
				terminalId: task.terminalId,
				workspaceId: task.workspaceId,
				chatSessionId: task.chatSessionId,
				agentSessionId: task.agentSessionId,
			}
		: undefined;

/** Starts a lead agent's tasks in worker agents, and tells the lead what happens. */
export class AnvilTeams {
	private timer: NodeJS.Timeout | undefined;
	private ticking = false;
	private tickAgain = false;
	private stopped = false;
	private readonly goneSince = new Map<string, number>();
	private readonly toldDiskLow = new Set<string>();

	constructor(
		private readonly db: HostDb,
		private readonly options: {
			workers: WorkerHost;
			outbox: Pick<AgentOutbox, "add">;
			findAgent: (
				expected: TerminalAgentBinding,
			) => TerminalAgentBinding | undefined;
			pollMs?: number;
			goneMs?: number;
			idleMs?: number;
		},
	) {
		for (const task of this.tasksWith("starting"))
			this.update(task.id, {
				status: task.terminalId ? "running" : "waiting",
			});
		this.wake();
	}

	stop() {
		this.stopped = true;
		clearTimeout(this.timer);
	}

	async list() {
		const rows = this.db
			.select()
			.from(anvilTeams)
			.orderBy(desc(anvilTeams.createdAt))
			.limit(LISTED_TEAMS)
			.all();
		return Promise.all(
			rows.map(async (row) => {
				const { lead: _, ...team } = row;
				const tasks = this.tasksOf(team.id);
				return {
					...team,
					waitingTasks: await this.waitingTasks(row, tasks),
					tasks: tasks.length,
					done: tasks.filter(({ status }) => status === "done").length,
					running: tasks.filter(({ status }) => ACTIVE.includes(status)).length,
					needsAnswer: tasks.filter(
						({ status }) => status === "blocked" || status === "failed",
					).length,
				};
			}),
		);
	}

	/** Tasks that do not go on until a person or the lead does something. */
	private async waitingTasks(team: Team, tasks: Task[]) {
		if (team.status !== "active") return [];
		const states = await Promise.all(
			tasks.map(async (task) => {
				const worker = workerOf(task);
				const isRunning = task.status === "running";
				return {
					id: task.id,
					title: task.title,
					status: task.status,
					startedAt: task.startedAt,
					workerState:
						isRunning && worker
							? (await this.options.workers.status(worker)).state
							: null,
					waitReason:
						task.status === "waiting"
							? this.waitReason(team, task, tasks)
							: null,
				};
			}),
		);
		// All tasks of a team wait for the same disk.
		const waitsForDisk = states.find(
			({ waitReason }) => waitReason === "disk_low",
		);
		return states.filter(
			(task) =>
				task.status === "blocked" ||
				task.status === "failed" ||
				task.workerState === "needs_input" ||
				task === waitsForDisk,
		);
	}

	async get(id: string) {
		const { lead, ...team } = this.team(id);
		const tasks = this.tasksOf(id);
		return {
			...team,
			lead: lead && {
				workspaceId: lead.workspaceId,
				terminalId: this.options.findAgent(lead)?.terminalId ?? null,
				chatSessionId: lead.chatSessionId ?? null,
			},
			tasks: await Promise.all(
				tasks.map(async (task) => {
					const worker = workerOf(task);
					const workerState: WorkerState | null =
						worker && task.status === "running"
							? (await this.options.workers.status(worker)).state
							: null;
					return {
						...task,
						workerState,
						waitReason:
							team.status === "active" && task.status === "waiting"
								? this.waitReason({ lead, ...team }, task, tasks)
								: null,
					};
				}),
			),
		};
	}

	async start(
		input: TeamInput & { projectId: string; workspaceId?: string },
		lead?: TerminalAgentBinding,
	) {
		if (lead) this.assertNotWorker(lead);
		this.assertTasks([], input.tasks, input.workspaceId ?? null, lead);
		const id = randomUUID();
		this.db.transaction((tx) => {
			tx.insert(anvilTeams)
				.values({
					id,
					projectId: input.projectId,
					workspaceId: input.workspaceId,
					name: input.name,
					goal: input.goal,
					maxWorkers: input.maxWorkers,
					status: "active",
					lead,
					createdAt: Date.now(),
				})
				.run();
			tx.insert(anvilTeamTasks)
				.values(this.taskRows(id, input.tasks, 0, lead))
				.run();
		});
		this.wake();
		return this.get(id);
	}

	async addTasks(id: string, input: TeamTaskInput[]) {
		const team = this.activeTeam(id);
		const tasks = this.tasksOf(id);
		this.assertTasks(tasks, input, team.workspaceId, team.lead);
		this.db
			.insert(anvilTeamTasks)
			.values(this.taskRows(id, input, tasks.length, team.lead))
			.run();
		this.wake();
		return this.get(id);
	}

	async finish(id: string, conclusion: string) {
		this.activeTeam(id);
		const tasks = this.tasksOf(id);
		const active = tasks.filter(({ status }) => ACTIVE.includes(status));
		if (active.length > 0)
			throw refuse(
				`These tasks still run: ${active.map(({ key }) => key).join(", ")}. Wait for them, or stop them with task_stop.`,
			);
		await this.close(id, "finished", conclusion);
		return this.get(id);
	}

	/** `by` is the terminal of the agent that asked. */
	async stopTeam(id: string, by?: string) {
		const team = this.team(id);
		if (team.status !== "active") return this.get(id);
		await this.close(id, "stopped");
		if (team.lead && !this.isLead(team, by))
			this.options.outbox.add(team.lead, teamStoppedText(team));
		return this.get(id);
	}

	async stopTask(id: string, by?: string) {
		const task = this.task(id);
		if (ENDED.includes(task.status)) return task;
		const team = this.activeTeam(task.teamId);
		await this.cancel(task);
		if (!this.isLead(team, by)) this.tellLead(team, "stopped", task);
		this.wake();
		return this.task(id);
	}

	/** `message` can only be absent for a task that starts again as it was. */
	async continueTask(id: string, message?: string, fromUser = false) {
		const task = this.task(id);
		const team = this.activeTeam(task.teamId);
		if (task.status === "waiting" || task.status === "starting")
			throw refuse(
				"This task has not started yet. Send the message when it runs.",
			);
		const worker = workerOf(task);
		const followUp =
			message || worker
				? saidBy(message ?? "Continue this task.", fromUser)
				: null;
		if (task.status === "running" && worker && followUp) {
			const { agent } = await this.options.workers.status(worker);
			if (!agent)
				throw refuse("Anvil cannot send a message to this worker now.");
			this.options.outbox.add(agent, followUpText(task, followUp));
			this.update(id, { remindedAt: Date.now(), leadToldIdle: false });
			if (fromUser) this.tellLead(team, "answered", task, message);
			return this.task(id);
		}
		this.update(id, {
			status: "waiting",
			followUp,
			report: null,
			reason: null,
			remindedAt: null,
			leadToldIdle: false,
			finishedAt: null,
		});
		if (fromUser)
			this.tellLead(
				team,
				task.status === "blocked" ? "answered" : "restarted",
				this.task(id),
				message,
			);
		this.wake();
		return this.task(id);
	}

	async reportDone(
		id: string,
		report: TeamTaskReport,
		allowUncommitted = false,
	) {
		const { team, status, place, workspaceId } = this.reporting(id);
		this.assertRuns(report.runIds);
		if (place === "own" && workspaceId && !allowUncommitted) {
			if (await this.options.workers.hasUncommittedFiles(workspaceId))
				throw refuse(
					"This workspace has files that are not committed, so other tasks cannot use them. Commit or remove them, then report again. To leave them on purpose, set allowUncommitted (--allow-uncommitted).",
				);
			this.reporting(id);
		}
		this.update(id, {
			status: "done",
			report,
			reason: null,
			finishedAt: Date.now(),
		});
		if (status !== "done") this.tellLead(team, "done", this.task(id));
		this.wake();
		return this.task(id);
	}

	reportBlocked(id: string, reason: string, needs?: string) {
		const { team } = this.reporting(id);
		this.update(id, {
			status: "blocked",
			reason: needs ? `${reason}\n\nNeeds: ${needs}` : reason,
		});
		const task = this.task(id);
		this.tellLead(team, "blocked", task);
		this.wake();
		return task;
	}

	private wake() {
		if (this.stopped) return;
		if (this.ticking) {
			this.tickAgain = true;
			return;
		}
		this.schedule(0);
	}

	private schedule(delay: number) {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => void this.tick(), delay);
		this.timer.unref();
	}

	private async tick() {
		this.ticking = true;
		this.tickAgain = false;
		let teams: Team[] = [];
		try {
			teams = this.db
				.select()
				.from(anvilTeams)
				.where(eq(anvilTeams.status, "active"))
				.orderBy(asc(anvilTeams.createdAt))
				.all();
			await Promise.all(
				this.tasksWith("running").map((task) =>
					this.watch(task).catch((error) => {
						if (!this.stopped)
							console.warn("[anvil-teams] could not check a worker:", error);
					}),
				),
			);
			for (const team of teams) await this.startReady(team);
		} catch (error) {
			if (!this.stopped)
				console.warn("[anvil-teams] could not update the teams:", error);
		} finally {
			this.ticking = false;
		}
		if (this.stopped) return;
		if (this.tickAgain) this.schedule(0);
		else if (teams.length > 0) this.schedule(this.options.pollMs ?? POLL_MS);
	}

	private async watch({ id, teamId }: Task) {
		const worker = workerOf(this.task(id));
		if (!worker) return;
		const { state, agent } = await this.options.workers.status(worker);
		const task = this.task(id);
		if (task.status !== "running") return;
		if (state === "gone") {
			const since = this.goneSince.get(id) ?? Date.now();
			this.goneSince.set(id, since);
			if (Date.now() - since < (this.options.goneMs ?? GONE_MS)) return;
			this.goneSince.delete(id);
			this.fail(task, "The worker closed before it reported.", "closed");
			return;
		}
		this.goneSince.delete(id);
		if (!agent) return;
		if (
			agent.terminalId !== task.terminalId ||
			(agent.agentSessionId ?? null) !== task.agentSessionId
		)
			this.update(id, {
				terminalId: agent.terminalId,
				agentSessionId: agent.agentSessionId ?? null,
			});
		if (
			state !== "idle" ||
			task.leadToldIdle ||
			agent.lastEventAt < (task.startedAt ?? 0) ||
			Date.now() - agent.lastEventAt < (this.options.idleMs ?? IDLE_MS) ||
			this.waitsForRun(agent.terminalId)
		)
			return;
		if (task.remindedAt === null) {
			this.update(id, { remindedAt: Date.now() });
			this.options.outbox.add(agent, reminderText(task));
		} else if (agent.lastEventAt > task.remindedAt) {
			this.update(id, { leadToldIdle: true });
			this.tellLead(this.team(teamId), "idle", task);
		}
	}

	private async startReady(team: Team) {
		for (const { id } of this.tasksOf(team.id)) {
			if (this.stopped || this.team(team.id).status !== "active") return;
			const tasks = this.tasksOf(team.id);
			const task = tasks.find((other) => other.id === id);
			if (task?.status !== "waiting") continue;
			const reason = this.waitReason(team, task, tasks);
			if (reason === null) await this.startTask(team, task, tasks);
			else if (reason === "disk_low" && !this.toldDiskLow.has(team.id)) {
				this.toldDiskLow.add(team.id);
				this.tellLead(team, "disk_low", task);
			}
		}
	}

	private waitReason(team: Team, task: Task, tasks: Task[]): WaitReason | null {
		const done = new Set(
			tasks.filter(({ status }) => status === "done").map(({ key }) => key),
		);
		if (task.dependsOn.some((key) => !done.has(key))) return "dependencies";
		const active = this.tasksWith(...ACTIVE);
		if (
			active.length >= MAX_HOST_WORKERS ||
			active.filter(({ teamId }) => teamId === team.id).length >=
				team.maxWorkers
		)
			return "worker_limit";
		if (task.place === "lead" || task.branch) return null;
		const free = this.options.workers.freeBytes(team.projectId);
		const settingUp = active.filter(
			({ place, startedAt }) =>
				place === "own" && Date.now() - (startedAt ?? 0) < SETUP_MS,
		).length;
		return free !== null && free < MIN_FREE_BYTES + settingUp * SETUP_BYTES
			? "disk_low"
			: null;
	}

	private async startTask(team: Team, { id }: Task, tasks: Task[]) {
		this.update(id, { status: "starting", startedAt: Date.now() });
		try {
			const task = this.task(id);
			const worker = workerOf(task);
			if (task.followUp && worker) {
				const { agent } = await this.options.workers.status(worker);
				if (agent && this.task(id).status === "starting") {
					this.options.outbox.add(agent, followUpText(task, task.followUp));
					this.update(id, { status: "running", followUp: null });
					return;
				}
			}
			const workspaceId = await this.prepareWorkspace(team, task);
			if (this.task(id).status !== "starting") return;
			const terminalId = randomUUID();
			this.update(id, {
				terminalId,
				chatSessionId: null,
				agentSessionId: null,
			});
			const { chatSessionId = null } = await this.options.workers.launch({
				terminalId,
				workspaceId,
				agent: task.agent,
				model: task.model ?? undefined,
				effort: task.effort ?? undefined,
				surface: team.lead?.chatSessionId ? "chat" : "terminal",
				prompt: workerPrompt(
					team,
					task,
					tasks.filter(({ key }) => task.dependsOn.includes(key)),
				),
			});
			this.update(id, { chatSessionId });
			const { status } = this.task(id);
			if (status === "starting")
				this.update(id, { status: "running", followUp: null });
			// It was stopped during the launch. "waiting": and then started again.
			else if (status === "canceled" || status === "waiting")
				await this.stopWorker(this.task(id));
		} catch (error) {
			const task = this.task(id);
			if (task.status !== "starting") return;
			this.fail(
				task,
				error instanceof Error ? error.message : String(error),
				"failed",
			);
		}
	}

	private async prepareWorkspace(team: Team, task: Task) {
		if (task.place === "lead") {
			if (!team.workspaceId) throw new Error("The lead has no workspace.");
			this.update(task.id, { workspaceId: team.workspaceId });
			return team.workspaceId;
		}
		const workspaceId = task.workspaceId ?? randomUUID();
		if (task.branch) return workspaceId;
		this.update(task.id, { workspaceId });
		const base =
			team.workspaceId &&
			this.db
				.select({ branch: workspaces.branch })
				.from(workspaces)
				.where(eq(workspaces.id, team.workspaceId))
				.get()?.branch;
		const { branch } = await this.options.workers.createWorkspace({
			id: workspaceId,
			projectId: team.projectId,
			name: `${team.name} ${task.key}`,
			baseBranch: base || undefined,
			tag: team.name,
		});
		this.update(task.id, { branch });
		return workspaceId;
	}

	private async close(
		id: string,
		status: "finished" | "stopped",
		conclusion?: string,
	) {
		this.db
			.update(anvilTeams)
			.set({ status, conclusion, finishedAt: Date.now() })
			.where(eq(anvilTeams.id, id))
			.run();
		await Promise.all(
			this.tasksOf(id)
				.filter((task) => !ENDED.includes(task.status))
				.map((task) => this.cancel(task)),
		);
	}

	private async cancel(task: Task) {
		this.update(task.id, { status: "canceled", finishedAt: Date.now() });
		if (task.status !== "starting") await this.stopWorker(task);
	}

	private async stopWorker(task: Task) {
		const worker = workerOf(task);
		if (!worker) return;
		try {
			await this.options.workers.stop(worker);
		} catch (error) {
			console.warn("[anvil-teams] could not stop a worker:", error);
		}
	}

	private fail(task: Task, reason: string, notice: "closed" | "failed") {
		this.update(task.id, { status: "failed", reason, finishedAt: Date.now() });
		this.tellLead(this.team(task.teamId), notice, task);
	}

	private tellLead(
		team: Team,
		kind: Parameters<typeof leadNotice>[2],
		task: Task,
		userMessage?: string,
	) {
		if (team.lead)
			this.options.outbox.add(
				team.lead,
				leadNotice(team, this.tasksOf(team.id), kind, task, userMessage),
			);
	}

	private isLead(team: Team, terminalId?: string) {
		return (
			!!terminalId &&
			!!team.lead &&
			this.options.findAgent(team.lead)?.terminalId === terminalId
		);
	}

	private waitsForRun(terminalId: string) {
		return this.db
			.select({ notify: anvilTrainingRuns.notify })
			.from(anvilTrainingRuns)
			.where(
				inArray(anvilTrainingRuns.status, ["queued", "running", "canceling"]),
			)
			.all()
			.some(({ notify }) => notify?.terminalId === terminalId);
	}

	private reporting(id: string) {
		const task = this.task(id);
		const team = this.team(task.teamId);
		if (team.status !== "active" || task.status === "canceled")
			throw refuse("This task was stopped. Do not continue it.");
		if (task.status === "waiting") throw refuse("This task is not running.");
		return { ...task, team };
	}

	private assertRuns(ids: string[]) {
		if (ids.length === 0) return;
		const found = this.db
			.select({ id: anvilTrainingRuns.id })
			.from(anvilTrainingRuns)
			.where(inArray(anvilTrainingRuns.id, ids))
			.all()
			.map(({ id }) => id);
		const missing = ids.filter((id) => !found.includes(id));
		if (missing.length > 0)
			throw refuse(
				`These training runs do not exist: ${missing.join(", ")}.`,
				"BAD_REQUEST",
			);
	}

	private assertNotWorker(agent: TerminalAgentBinding) {
		const isWorker = this.db
			.select({ id: anvilTeamTasks.id })
			.from(anvilTeamTasks)
			.innerJoin(anvilTeams, eq(anvilTeams.id, anvilTeamTasks.teamId))
			.where(
				and(
					eq(anvilTeams.status, "active"),
					eq(anvilTeamTasks.terminalId, agent.terminalId),
					notInArray(anvilTeamTasks.status, ["canceled"]),
				),
			)
			.get();
		if (isWorker)
			throw refuse("A worker cannot start a team. Report to your lead agent.");
	}

	private assertTasks(
		existing: Task[],
		added: TeamTaskInput[],
		workspaceId: string | null,
		lead?: TerminalAgentBinding | null,
	) {
		if (existing.length + added.length > MAX_TASKS)
			throw refuse(`A team can have ${MAX_TASKS} tasks.`, "BAD_REQUEST");
		const error = taskGraphError([...existing, ...added]);
		if (error) throw refuse(error, "BAD_REQUEST");
		if (!workspaceId && added.some(({ workspace }) => workspace === "lead"))
			throw refuse(
				"Only an agent in a workspace can share its checkout.",
				"BAD_REQUEST",
			);
		for (const agent of new Set(
			added.map((task) => this.agentFor(task, lead)),
		)) {
			if (!this.options.workers.hasAgent(agent))
				throw refuse(
					`The agent ${agent} is not set up on this machine.`,
					"BAD_REQUEST",
				);
		}
	}

	private agentFor(task: TeamTaskInput, lead?: TerminalAgentBinding | null) {
		return task.agent ?? lead?.agentId ?? "claude";
	}

	private taskRows(
		teamId: string,
		tasks: TeamTaskInput[],
		position: number,
		lead?: TerminalAgentBinding | null,
	) {
		return tasks.map((task, index) => ({
			id: randomUUID(),
			teamId,
			position: position + index,
			key: task.key,
			title: task.title,
			instructions: task.instructions,
			dependsOn: task.dependsOn,
			place: task.workspace,
			agent: this.agentFor(task, lead),
			model: task.model,
			effort: task.effort,
			status: "waiting" as const,
		}));
	}

	private team(id: string) {
		const team = this.db
			.select()
			.from(anvilTeams)
			.where(eq(anvilTeams.id, id))
			.get();
		if (!team) throw refuse("This team does not exist.", "NOT_FOUND");
		return team;
	}

	private activeTeam(id: string) {
		const team = this.team(id);
		if (team.status !== "active") throw refuse("This team is closed.");
		return team;
	}

	private task(id: string) {
		const task = this.db
			.select()
			.from(anvilTeamTasks)
			.where(eq(anvilTeamTasks.id, id))
			.get();
		if (!task) throw refuse("This task does not exist.", "NOT_FOUND");
		return task;
	}

	private tasksOf(teamId: string) {
		return this.db
			.select()
			.from(anvilTeamTasks)
			.where(eq(anvilTeamTasks.teamId, teamId))
			.orderBy(asc(anvilTeamTasks.position))
			.all();
	}

	private tasksWith(...statuses: TeamTaskStatus[]) {
		return this.db
			.select()
			.from(anvilTeamTasks)
			.where(inArray(anvilTeamTasks.status, statuses))
			.all();
	}

	private update(id: string, values: Partial<Task>) {
		this.db
			.update(anvilTeamTasks)
			.set(values)
			.where(eq(anvilTeamTasks.id, id))
			.run();
	}
}
