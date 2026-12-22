import { z } from "zod";

export const teamStatuses = ["active", "finished", "stopped"] as const;
export type TeamStatus = (typeof teamStatuses)[number];

export const teamTaskStatuses = [
	"waiting",
	"starting",
	"running",
	"blocked",
	"done",
	"failed",
	"canceled",
] as const;
export type TeamTaskStatus = (typeof teamTaskStatuses)[number];

/** `lead`: the worker shares the checkout of the lead, for work that changes no files. */
export const teamTaskPlaces = ["own", "lead"] as const;
export type TeamTaskPlace = (typeof teamTaskPlaces)[number];

const taskKey = z
	.string()
	.regex(
		/^[a-z0-9][a-z0-9-]{0,39}$/,
		"Use lowercase letters, numbers and hyphens",
	);

export const teamTaskInputSchema = z.object({
	key: taskKey.describe(
		"Short name, unique in the team, for example tokenizer",
	),
	title: z.string().trim().min(1).max(120),
	instructions: z
		.string()
		.trim()
		.min(1)
		.max(20_000)
		.describe(
			"What to do, which files the worker can change, and how to check the result. The worker sees only this, the team goal, and the results of the tasks it depends on.",
		),
	dependsOn: z
		.array(taskKey)
		.max(20)
		.default([])
		.describe("Keys of tasks that must be done first"),
	workspace: z
		.enum(teamTaskPlaces)
		.default("own")
		.describe(
			"own: a new workspace and branch. lead: your checkout, only for a task that changes no files. It needs no disk space.",
		),
	agent: z
		.string()
		.min(1)
		.max(200)
		.optional()
		.describe("Agent preset, for example claude or codex. Default: your own."),
	model: z.string().min(1).max(200).optional(),
	effort: z.string().min(1).max(50).optional(),
});
export type TeamTaskInput = z.output<typeof teamTaskInputSchema>;

export const teamInputSchema = z.object({
	name: z
		.string()
		.trim()
		.min(1)
		.max(40)
		.describe("Short name. The sidebar groups the workspaces under it."),
	goal: z.string().trim().min(1).max(4000),
	maxWorkers: z
		.number()
		.int()
		.min(1)
		.max(8)
		.default(3)
		.describe("Most workers that run at the same time"),
	tasks: z.array(teamTaskInputSchema).min(1).max(50),
});
export type TeamInput = z.output<typeof teamInputSchema>;

export const teamTaskReportSchema = z.object({
	summary: z.string().trim().min(1).max(4000).describe("What you did"),
	files: z
		.array(z.string().min(1).max(500))
		.max(200)
		.default([])
		.describe("Files that you changed"),
	checks: z
		.string()
		.trim()
		.max(4000)
		.optional()
		.describe("Commands that you ran to check the work, and their results"),
	runIds: z
		.array(z.uuid())
		.max(50)
		.default([])
		.describe("Training runs that support the result"),
});
export type TeamTaskReport = z.output<typeof teamTaskReportSchema>;

interface TaskNode {
	key: string;
	dependsOn: string[];
}

/** Why these tasks can never all run, or null. */
export function taskGraphError(tasks: TaskNode[]): string | null {
	const byKey = new Map(tasks.map((task) => [task.key, task]));
	if (byKey.size !== tasks.length) return "Two tasks have the same key.";
	for (const { key, dependsOn } of tasks) {
		const missing = dependsOn.find((other) => !byKey.has(other));
		if (missing)
			return `Task ${key} depends on ${missing}, which is not in the team.`;
	}
	const finished = new Set<string>();
	let left = tasks;
	while (left.length > 0) {
		const isReady = ({ dependsOn }: TaskNode) =>
			dependsOn.every((key) => finished.has(key));
		const ready = left.filter(isReady);
		if (ready.length === 0)
			return `These tasks wait for each other: ${left.map(({ key }) => key).join(", ")}.`;
		left = left.filter((task) => !ready.includes(task));
		for (const { key } of ready) finished.add(key);
	}
	return null;
}
