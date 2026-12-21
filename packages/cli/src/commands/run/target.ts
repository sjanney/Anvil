import { CLIError } from "@superset/cli-framework";
import { readPublicEnv } from "@superset/shared/public-env";
import type { localRunClient } from "./local";

export async function resolveRunTarget(
	client: ReturnType<typeof localRunClient>,
	requested?: string,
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
	const project = requested
		? (projects.find(
				({ id, repoPath }) => id === requested || repoPath === requested,
			) ?? (named.length === 1 ? named[0] : undefined))
		: (projects.find(({ id }) => id === workspace?.projectId) ??
			(projects.length === 1 ? projects[0] : undefined));
	if (!project) {
		throw new CLIError(
			"Choose a local project with --project",
			projects.map(({ name, id }) => `${name} (${id})`).join("\n") ||
				"Add a project in Anvil first",
		);
	}
	return {
		projectId: project.id,
		workspaceId: workspace?.projectId === project.id ? workspace.id : undefined,
	};
}
