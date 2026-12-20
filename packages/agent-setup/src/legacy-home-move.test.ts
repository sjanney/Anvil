import { Database } from "bun:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	renameSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
	moveLegacyAppHome,
	repairGitWorktrees,
	rewriteLegacyHomePaths,
} from "./legacy-home-move";
import { isDefaultAppHomeDir } from "./paths";

let home: string;
const originalHome = process.env.HOME;

beforeEach(() => {
	home = realpathSync(mkdtempSync(path.join(tmpdir(), "legacy-home-")));
	process.env.HOME = home;
});

afterEach(() => {
	rmSync(home, { recursive: true, force: true });
	process.env.HOME = originalHome;
});

const paradev = () => path.join(home, ".paradev");
const superset = () => path.join(home, ".superset");

function write(file: string, content: string) {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, content);
}

// ANVIL: Anvil keeps its own ~/.anvil and never moves an installed Paradev's home.
describe("moveLegacyAppHome", () => {
	const anvil = () => path.join(home, ".anvil");

	it("uses ~/.anvil on a fresh machine", () => {
		const env: NodeJS.ProcessEnv = {};

		expect(moveLegacyAppHome(env)).toEqual({
			homeDir: anvil(),
			move: "nothing-to-move",
		});
		expect(env.SUPERSET_HOME_DIR).toBe(anvil());
	});

	it("leaves ~/.superset and ~/.paradev where they are", () => {
		write(path.join(superset(), "local.db"), "superset");
		write(path.join(paradev(), "local.db"), "paradev");

		expect(moveLegacyAppHome({}).move).toBe("nothing-to-move");
		expect(lstatSync(superset()).isDirectory()).toBe(true);
		expect(readFileSync(path.join(superset(), "local.db"), "utf8")).toBe(
			"superset",
		);
		expect(readFileSync(path.join(paradev(), "local.db"), "utf8")).toBe(
			"paradev",
		);
		expect(existsSync(anvil())).toBe(false);
	});

	it("keeps a custom home", () => {
		const custom = path.join(home, "elsewhere");
		expect(moveLegacyAppHome({ SUPERSET_HOME_DIR: custom })).toEqual({
			homeDir: custom,
			move: "custom-home",
		});
	});
});

describe("rewriteLegacyHomePaths", () => {
	it("rewrites paths under the old home and nothing else", () => {
		const db = new Database(":memory:");
		db.run("CREATE TABLE workspaces (worktree_path TEXT)");
		for (const value of [
			"/u/.superset/worktrees/app/main",
			"/u/.superset",
			"/u/.superset-dev/worktrees/x",
			"/u/code/app",
			null,
		]) {
			db.prepare("INSERT INTO workspaces VALUES (?)").run(value);
		}
		const move = { from: "/u/.superset", to: "/u/.paradev" };

		expect(
			rewriteLegacyHomePaths(db, [["workspaces", "worktree_path"]], move),
		).toBe(2);
		expect(
			db
				.query("SELECT worktree_path AS p FROM workspaces")
				.all()
				.map((row) => (row as { p: string | null }).p),
		).toEqual([
			"/u/.paradev/worktrees/app/main",
			"/u/.paradev",
			"/u/.superset-dev/worktrees/x",
			"/u/code/app",
			null,
		]);
		expect(
			rewriteLegacyHomePaths(db, [["workspaces", "worktree_path"]], move),
		).toBe(0);
	});
});

describe("repairGitWorktrees", () => {
	it("points git at a moved worktree past a deleted one", async () => {
		const repo = path.join(home, "repo");
		const git = (...args: string[]) =>
			execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" });
		mkdirSync(repo);
		git("init", "-q");
		git(
			"-c",
			"user.email=t@t",
			"-c",
			"user.name=t",
			"commit",
			"-q",
			"--allow-empty",
			"-m",
			"x",
		);
		const before = path.join(home, "old", "wt");
		const after = path.join(home, "new", "wt");
		git("worktree", "add", "-q", before);
		mkdirSync(path.dirname(after));
		renameSync(before, after);

		await repairGitWorktrees(
			[
				{ repoPath: repo, worktreePath: path.join(home, "deleted", "wt") },
				{ repoPath: repo, worktreePath: after },
			],
			path.join(home, "old"),
		);

		expect(git("worktree", "list", "--porcelain")).toContain(
			`worktree ${after}`,
		);
	});
});

describe("isDefaultAppHomeDir", () => {
	it("counts the pre-rename home and its link as the default", () => {
		mkdirSync(paradev());
		symlinkSync(".paradev", superset());

		expect(isDefaultAppHomeDir(superset())).toBe(true);
		expect(isDefaultAppHomeDir(paradev())).toBe(true);
		expect(isDefaultAppHomeDir(path.join(home, "elsewhere"))).toBe(false);
	});
});
