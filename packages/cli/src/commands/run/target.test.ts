import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { resolveRunTarget } from "./target";

const cleanups: string[] = [];
afterEach(() => {
	for (const directory of cleanups.splice(0))
		rmSync(directory, { recursive: true, force: true });
});

function folder() {
	const path = mkdtempSync(join(tmpdir(), "anvil-project-"));
	cleanups.push(path);
	return path;
}

function fakeClient(
	projects: { id: string; name: string; repoPath: string }[],
) {
	const added: { name: string; repoPath: string }[] = [];
	const client = {
		project: {
			list: { query: async () => projects },
			create: {
				mutate: async ({
					name,
					mode,
				}: {
					name: string;
					mode: { repoPath: string };
				}) => {
					added.push({ name, repoPath: mode.repoPath });
					return { projectId: "added", repoPath: mode.repoPath, created: true };
				},
			},
		},
		workspace: { list: { query: async () => [] } },
	};
	return { client: client as never, added };
}

test("a path with a trailing slash finds the project of that folder", async () => {
	const path = folder();
	const { client, added } = fakeClient([
		{ id: "p1", name: "tiny", repoPath: path },
	]);
	expect(await resolveRunTarget(client, `${path}/`)).toEqual({
		projectId: "p1",
		workspaceId: undefined,
	});
	expect(added).toEqual([]);
});

test("a folder that is not a project yet is added", async () => {
	const path = folder();
	const { client, added } = fakeClient([]);
	expect((await resolveRunTarget(client, path)).projectId).toBe("added");
	expect(added).toEqual([{ name: basename(path), repoPath: path }]);
});

test("a read does not add a folder", async () => {
	const { client, added } = fakeClient([]);
	await expect(
		resolveRunTarget(client, folder(), { addFolder: false }),
	).rejects.toThrow("Choose a local project with --project");
	expect(added).toEqual([]);
});
