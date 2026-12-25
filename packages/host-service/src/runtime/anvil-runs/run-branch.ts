import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { git, SOURCE_FILE } from "./reproducibility";

export interface RunBranch {
	branch: string;
	commit: string;
	/** New files of the run that are not code, such as data. They are not in the branch. */
	leftOut: string[];
}

interface BranchSource {
	id: string;
	name: string;
	args: readonly string[];
	snapshot: string;
	/** What follows the name of the run in the commit message. */
	notes: string[];
}

/**
 * Makes a branch with the saved code of a run, on top of the commit it started
 * from. It never touches the checkout, its index or an existing branch.
 */
export async function createRunBranch(
	cwd: string,
	{ id, name, args, snapshot, notes }: BranchSource,
): Promise<RunBranch> {
	const [, parent] = (
		await git(cwd, ["rev-list", "--parents", "-n", "1", snapshot])
	)
		.trim()
		.split(" ");
	const base =
		parent ??
		(await git(cwd, ["hash-object", "-t", "tree", "--stdin"], {}, "")).trim();
	const added = await git(cwd, [
		"diff-tree",
		"-r",
		"-z",
		"--no-renames",
		"--diff-filter=A",
		"--name-only",
		base,
		`${snapshot}^{tree}`,
	]);
	const leftOut = added
		.split("\0")
		.filter(
			(file) =>
				file &&
				!SOURCE_FILE.test(file) &&
				!args.some((argument) => argument.includes(basename(file))),
		);
	const tree = await treeWithout(cwd, snapshot, leftOut);
	const isUnchanged =
		parent &&
		(await git(cwd, ["rev-parse", `${parent}^{tree}`])).trim() === tree;
	const commit = isUnchanged
		? parent
		: await commitTree(
				cwd,
				tree,
				parent,
				[name, ...notes, `Anvil run ${id}`].join("\n\n"),
			);
	const slug = name
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "")
		.slice(0, 40)
		.replace(/-$/, "");
	const branch = `anvil/${slug ? `${slug}-` : ""}${id.slice(0, 8)}`;
	// The empty old value makes Git refuse a branch that exists.
	await git(cwd, ["update-ref", `refs/heads/${branch}`, commit, ""]);
	return { branch, commit, leftOut };
}

async function treeWithout(cwd: string, snapshot: string, files: string[]) {
	const scratch = await mkdtemp(join(tmpdir(), "anvil-index-"));
	try {
		const env = { GIT_INDEX_FILE: join(scratch, "index") };
		const root = (await git(cwd, ["rev-parse", "--show-toplevel"])).trim();
		await git(root, ["read-tree", snapshot], env);
		if (files.length > 0)
			await git(
				root,
				["update-index", "-z", "--force-remove", "--stdin"],
				env,
				`${files.join("\0")}\0`,
			);
		return (await git(root, ["write-tree"], env)).trim();
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
}

async function commitTree(
	cwd: string,
	tree: string,
	parent: string | undefined,
	message: string,
) {
	const args = [
		"commit-tree",
		tree,
		...(parent ? ["-p", parent] : []),
		"-m",
		message,
	];
	const commit = await git(cwd, args).catch(() =>
		// Git refuses to commit when the user has set no name and email.
		git(cwd, args, {
			GIT_AUTHOR_NAME: "Anvil",
			GIT_AUTHOR_EMAIL: "anvil@localhost",
			GIT_COMMITTER_NAME: "Anvil",
			GIT_COMMITTER_EMAIL: "anvil@localhost",
		}),
	);
	return commit.trim();
}
