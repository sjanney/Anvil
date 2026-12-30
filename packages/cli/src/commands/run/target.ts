import { existsSync } from "node:fs";
import { basename, isAbsolute, resolve } from "node:path";
import { CLIError } from "@superset/cli-framework";
import { readPublicEnv } from "@superset/shared/public-env";
import type { localRunClient } from "./local";

type RunClient = Pick<
	ReturnType<typeof localRunClient>,
	"project" | "workspace"
>;

const isPath = (value: string) =>
	isAbsolute(value) || value.startsWith(".") || value.includes("/");

export async function resolveRunTarget(
	client: RunClient,
	requested?: string,
	/** Adds a Git folder that is not a project yet. Off for reads. */
	{ addFolder = true }: { addFolder?: boolean } = {},
) {
	const workspaceId = readPublicEnv("WORKSPACE_ID");
	const [projects, workspaces] = await Promise.all([
		client.project.list.query(),
		workspaceId ? client.workspace.list.query() : [],
	]);
	const workspace = workspaces.find(({ id }) => id === workspaceId);
	const named = requested
		? projects.filter(({ name }) => name === requested)
		: [];
	const folder = requested && isPath(requested) ? resolve(requested) : null;
	const found = requested
		? (projects.find(
				({ id, repoPath }) =>
					id === requested ||
					repoPath === requested ||
					(folder !== null && resolve(repoPath) === folder),
			) ?? (named.length === 1 ? named[0] : undefined))
		: (projects.find(({ id }) => id === workspace?.projectId) ??
			(projects.length === 1 ? projects[0] : undefined));
	let projectId = found?.id;
	if (!projectId && folder && addFolder && existsSync(folder)) {
		const added = await client.project.create.mutate({
			name: basename(folder),
			mode: { kind: "importLocal", repoPath: folder },
		});
		projectId = added.projectId;
	}
	if (!projectId) {
		throw new CLIError(
			"Choose a local project with --project",
			[
				...projects.map(({ name, id }) => `${name} (${id})`),
				"Or give the path of a Git folder to add it as a project",
			].join("\n"),
		);
	}
	return {
		projectId,
		workspaceId: workspace?.projectId === projectId ? workspace.id : undefined,
	};
}
