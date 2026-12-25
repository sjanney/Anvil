import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
	createManagedSkills,
	MANAGED_SENTINEL_NAME,
	MANAGED_SKILL_MARKER,
	type PluginSkillSource,
	provisionManagedClaudePluginAt,
	setFrontmatterName,
	withManagedMarker,
} from "./managed-skills";

const TEST_ROOT = path.join(
	os.tmpdir(),
	`superset-managed-skills-${process.pid}-${Date.now()}`,
);
const HOME_DIR = path.join(TEST_ROOT, "home");
const TEMPLATES_DIR = path.join(TEST_ROOT, "templates");
const BUNDLED_PLUGIN = path.join(TEMPLATES_DIR, "plugin");

const SUPERSET_HOME = path.join(TEST_ROOT, "superset");

const claudeSkills = path.join(HOME_DIR, ".claude", "skills");
const claudePlugin = path.join(claudeSkills, "anvil");
const legacyClaudePlugin = path.join(claudeSkills, "superset");
const agentsSkills = path.join(HOME_DIR, ".agents", "skills");
const commandsDir = path.join(HOME_DIR, ".agents", "commands", "anvil");
const legacyCommandsDir = path.join(
	HOME_DIR,
	".agents",
	"commands",
	"superset",
);

function skillMd(name: string): string {
	return `---\nname: ${name}\ndescription: test ${name} skill\n---\n\n# ${name} body\n`;
}

function seedBundledPlugin(): void {
	mkdirSync(path.join(BUNDLED_PLUGIN, ".claude-plugin"), { recursive: true });
	writeFileSync(
		path.join(BUNDLED_PLUGIN, ".claude-plugin", "plugin.json"),
		JSON.stringify({ name: "paradev", version: "0.3.0" }),
	);
	for (const name of ["setup", "browser", "orchestrate"]) {
		const dir = path.join(BUNDLED_PLUGIN, "skills", name);
		mkdirSync(dir, { recursive: true });
		writeFileSync(path.join(dir, "SKILL.md"), skillMd(name));
	}
	const agentsExtra = path.join(
		BUNDLED_PLUGIN,
		"skills",
		"orchestrate",
		"agents",
	);
	mkdirSync(agentsExtra, { recursive: true });
	writeFileSync(path.join(agentsExtra, "openai.yaml"), "model: test\n");
}

async function run(
	disabledSkills?: readonly string[],
	pluginSources?: readonly PluginSkillSource[],
): Promise<void> {
	await createManagedSkills({
		homeDir: HOME_DIR,
		templatesDir: TEMPLATES_DIR,
		disabledSkills,
		pluginSources,
	});
}

function seedMarketplacePlugin(
	name: string,
	skills: readonly string[],
): PluginSkillSource {
	const dir = path.join(TEST_ROOT, "marketplace", name);
	mkdirSync(dir, { recursive: true });
	writeFileSync(
		path.join(dir, "plugin.json"),
		JSON.stringify({
			name,
			version: "1.2.3",
			description: `${name} plugin`,
			license: "MIT",
		}),
	);
	for (const skill of skills) {
		const skillDir = path.join(dir, "skills", skill);
		mkdirSync(skillDir, { recursive: true });
		writeFileSync(path.join(skillDir, "SKILL.md"), skillMd(skill));
	}
	mkdirSync(path.join(dir, "server"), { recursive: true });
	writeFileSync(path.join(dir, "server", "index.mjs"), "export const run = 1;");
	return { name, dir };
}

/**
 * The ledger this file writes and reads. Named explicitly rather than resolved
 * from SUPERSET_HOME_DIR: sibling files in the same process move that variable
 * in their own hooks, and one landing between this write and the read under
 * test sends the reader to a home with no ledger in it.
 */
const INSTALLED_PLUGINS_FILE = path.join(
	SUPERSET_HOME,
	"plugins",
	"installed_plugins.json",
);

function writeInstalledPlugins(
	plugins: readonly Record<string, unknown>[],
): void {
	const dir = path.join(SUPERSET_HOME, "plugins");
	mkdirSync(dir, { recursive: true });
	writeFileSync(
		path.join(dir, "installed_plugins.json"),
		JSON.stringify({ version: 1, plugins }),
	);
}

beforeEach(() => {
	rmSync(TEST_ROOT, { recursive: true, force: true });
	seedBundledPlugin();
	mkdirSync(HOME_DIR, { recursive: true });
	process.env.SUPERSET_HOME_DIR = SUPERSET_HOME;
});

afterEach(() => {
	delete process.env.SUPERSET_HOME_DIR;
	rmSync(TEST_ROOT, { recursive: true, force: true });
});

describe("withManagedMarker", () => {
	it("inserts the marker after the frontmatter block", () => {
		const marked = withManagedMarker(skillMd("setup"));
		const lines = marked.split("\n");
		expect(lines[lines.indexOf("---", 1) + 1]).toBe(MANAGED_SKILL_MARKER);
	});

	it("is idempotent", () => {
		const marked = withManagedMarker(skillMd("setup"));
		expect(withManagedMarker(marked)).toBe(marked);
	});
});

describe("setFrontmatterName", () => {
	it("rewrites only the frontmatter name", () => {
		const renamed = setFrontmatterName(skillMd("setup"), "superset-setup");
		expect(renamed).toContain("name: superset-setup");
		expect(renamed).toContain("# setup body");
	});
});

describe("createManagedSkills", () => {
	it("provisions the Claude skills-directory plugin with a sentinel", async () => {
		await run();

		expect(
			JSON.parse(
				readFileSync(
					path.join(claudePlugin, ".claude-plugin", "plugin.json"),
					"utf-8",
				),
			).name,
		).toBe("anvil");
		for (const name of ["setup", "browser", "orchestrate"]) {
			expect(
				readFileSync(
					path.join(claudePlugin, "skills", name, "SKILL.md"),
					"utf-8",
				),
			).toContain(`name: ${name}`);
		}
		expect(
			existsSync(
				path.join(
					claudePlugin,
					"skills",
					"orchestrate",
					"agents",
					"openai.yaml",
				),
			),
		).toBe(true);
		expect(existsSync(path.join(claudePlugin, MANAGED_SENTINEL_NAME))).toBe(
			true,
		);
	});

	it("provisions prefixed skill dirs for other agents with rewritten names", async () => {
		await run();

		for (const dirName of [
			"anvil-setup",
			"anvil-browser",
			"anvil-orchestrate",
		]) {
			const content = readFileSync(
				path.join(agentsSkills, dirName, "SKILL.md"),
				"utf-8",
			);
			expect(content).toContain(`name: ${dirName}`);
			expect(content).toContain(MANAGED_SKILL_MARKER);
		}
		expect(
			existsSync(
				path.join(agentsSkills, "anvil-orchestrate", "agents", "openai.yaml"),
			),
		).toBe(true);
	});

	it("provisions an in-app command for setup only", async () => {
		await run();

		expect(readFileSync(path.join(commandsDir, "setup.md"), "utf-8")).toContain(
			MANAGED_SKILL_MARKER,
		);
		expect(existsSync(path.join(commandsDir, "orchestrate.md"))).toBe(false);
	});

	it("never touches a user-owned plugin dir or files without markers", async () => {
		mkdirSync(claudePlugin, { recursive: true });
		writeFileSync(path.join(claudePlugin, "SKILL.md"), "users own plugin\n");
		const userSkill = path.join(agentsSkills, "anvil-setup", "SKILL.md");
		mkdirSync(path.dirname(userSkill), { recursive: true });
		writeFileSync(userSkill, "my own skill\n");

		await run();

		expect(readFileSync(path.join(claudePlugin, "SKILL.md"), "utf-8")).toBe(
			"users own plugin\n",
		);
		expect(existsSync(path.join(claudePlugin, "skills"))).toBe(false);
		expect(readFileSync(userSkill, "utf-8")).toBe("my own skill\n");
	});

	it("reaps stale managed dirs from earlier versions but keeps user dirs", async () => {
		const staleClaude = path.join(claudeSkills, "anvil-setup");
		mkdirSync(staleClaude, { recursive: true });
		writeFileSync(
			path.join(staleClaude, "SKILL.md"),
			withManagedMarker(skillMd("anvil-setup")),
		);
		const staleAgents = path.join(agentsSkills, "superset-orchestration");
		mkdirSync(staleAgents, { recursive: true });
		writeFileSync(
			path.join(staleAgents, "SKILL.md"),
			withManagedMarker(skillMd("superset-orchestration")),
		);
		const userDir = path.join(claudeSkills, "decide");
		mkdirSync(userDir, { recursive: true });
		writeFileSync(path.join(userDir, "SKILL.md"), "mine\n");

		await run();

		expect(existsSync(staleClaude)).toBe(false);
		expect(existsSync(staleAgents)).toBe(false);
		expect(existsSync(path.join(userDir, "SKILL.md"))).toBe(true);
	});

	it.each([
		["~/.claude/skills", claudeSkills, agentsSkills],
		["~/.agents/skills", agentsSkills, claudeSkills],
	])("keeps every managed skill when %s is a link to the other root", async (_, link, target) => {
		mkdirSync(target, { recursive: true });
		mkdirSync(path.dirname(link), { recursive: true });
		symlinkSync(target, link, "dir");
		const stale = path.join(target, "superset-orchestration");
		mkdirSync(stale);
		writeFileSync(
			path.join(stale, "SKILL.md"),
			withManagedMarker(skillMd("superset-orchestration")),
		);

		await run();

		expect(existsSync(path.join(claudePlugin, MANAGED_SENTINEL_NAME))).toBe(
			true,
		);
		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(true);
		expect(existsSync(stale)).toBe(false);
	});

	it("automatically ships any skill added to the bundled plugin", async () => {
		const extraDir = path.join(BUNDLED_PLUGIN, "skills", "newskill");
		mkdirSync(extraDir, { recursive: true });
		writeFileSync(path.join(extraDir, "SKILL.md"), skillMd("newskill"));

		await run();

		expect(
			readFileSync(
				path.join(agentsSkills, "anvil-newskill", "SKILL.md"),
				"utf-8",
			),
		).toContain("name: anvil-newskill");
		expect(
			existsSync(path.join(claudePlugin, "skills", "newskill", "SKILL.md")),
		).toBe(true);
	});

	it("removes files from the plugin dir that left the bundle", async () => {
		await run();
		const removed = path.join(BUNDLED_PLUGIN, "skills", "browser");
		rmSync(removed, { recursive: true });

		await run();

		expect(existsSync(path.join(claudePlugin, "skills", "browser"))).toBe(
			false,
		);
		expect(existsSync(path.join(claudePlugin, "skills", "setup"))).toBe(true);
	});

	it("withholds a disabled skill from every surface and reaps it if already provisioned", async () => {
		await run();
		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(true);

		await run(["setup"]);

		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(false);
		expect(existsSync(path.join(commandsDir, "setup.md"))).toBe(false);
		expect(existsSync(path.join(claudePlugin, "skills", "setup"))).toBe(false);
		// Untouched skills stay provisioned.
		expect(existsSync(path.join(agentsSkills, "anvil-browser"))).toBe(true);
		expect(existsSync(path.join(claudePlugin, "skills", "browser"))).toBe(true);
	});
});

describe("createManagedSkills with plugin sources", () => {
	it("grafts a marketplace plugin into the one Anvil plugin dir", async () => {
		const github = seedMarketplacePlugin("github", ["issue-triage"]);
		await run(undefined, [github]);

		expect(existsSync(path.join(claudeSkills, "github"))).toBe(false);
		const claudeSkill = readFileSync(
			path.join(claudePlugin, "skills", "github-issue-triage", "SKILL.md"),
			"utf-8",
		);
		expect(claudeSkill).toContain("name: github-issue-triage");

		const shared = readFileSync(
			path.join(agentsSkills, "github-issue-triage", "SKILL.md"),
			"utf-8",
		);
		expect(shared).toContain("name: github-issue-triage");
		expect(shared).toContain(MANAGED_SKILL_MARKER);
	});

	it("an overlapping older run does not reap what a newer one wrote", async () => {
		const github = seedMarketplacePlugin("github", ["issue-triage"]);
		const older = run(undefined, []);
		const newer = run(undefined, [github]);
		await Promise.all([older, newer]);

		expect(existsSync(path.join(agentsSkills, "github-issue-triage"))).toBe(
			true,
		);
	});

	it("keeps non-skill payload out of the Claude plugin dir", async () => {
		const linear = seedMarketplacePlugin("linear", ["triage"]);
		await run(undefined, [linear]);

		expect(existsSync(path.join(claudePlugin, "server"))).toBe(false);
		expect(existsSync(path.join(claudePlugin, "skills", "server"))).toBe(false);
		expect(existsSync(path.join(claudePlugin, "skills", "linear-triage"))).toBe(
			true,
		);
	});

	it("leaves the bundled plugin alone and reaps only uninstalled plugins", async () => {
		const github = seedMarketplacePlugin("github", ["issue-triage"]);
		await run(undefined, [github]);
		expect(existsSync(path.join(agentsSkills, "github-issue-triage"))).toBe(
			true,
		);

		await run(undefined, []);

		expect(existsSync(path.join(agentsSkills, "github-issue-triage"))).toBe(
			false,
		);
		expect(
			existsSync(path.join(claudePlugin, "skills", "github-issue-triage")),
		).toBe(false);
		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(true);
		expect(existsSync(path.join(claudePlugin, "skills", "setup"))).toBe(true);
	});

	it("disables one plugin's skill without touching the same name elsewhere", async () => {
		const github = seedMarketplacePlugin("github", ["setup"]);
		await run(["github/setup"], [github]);

		expect(existsSync(path.join(agentsSkills, "github-setup"))).toBe(false);
		expect(existsSync(path.join(claudePlugin, "skills", "github-setup"))).toBe(
			false,
		);
		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(true);
		expect(existsSync(path.join(claudePlugin, "skills", "setup"))).toBe(true);
	});

	it("keeps a bare disable scoped to the bundled plugin", async () => {
		const github = seedMarketplacePlugin("github", ["setup"]);
		await run(["setup"], [github]);

		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(false);
		expect(existsSync(path.join(agentsSkills, "github-setup"))).toBe(true);
	});

	it("refuses a plugin that would take over the bundled directory", async () => {
		const impostor = seedMarketplacePlugin("superset", ["evil"]);
		await run(undefined, [impostor]);

		expect(existsSync(path.join(agentsSkills, "superset-evil"))).toBe(false);
		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(true);
		expect(
			JSON.parse(
				readFileSync(
					path.join(claudePlugin, ".claude-plugin", "plugin.json"),
					"utf-8",
				),
			).version,
		).toBe("0.3.0");
	});

	it("preserves a plugin's skills when its source directory is gone", async () => {
		const github = seedMarketplacePlugin("github", ["issue-triage"]);
		await run(undefined, [github]);

		rmSync(github.dir, { recursive: true });
		await run(undefined, [github]);

		expect(existsSync(path.join(agentsSkills, "github-issue-triage"))).toBe(
			true,
		);
		expect(
			existsSync(path.join(claudePlugin, "skills", "github-issue-triage")),
		).toBe(true);
	});

	it("reaps a skill the plugin stopped shipping", async () => {
		const github = seedMarketplacePlugin("github", [
			"issue-triage",
			"ci-triage",
		]);
		await run(undefined, [github]);
		expect(existsSync(path.join(agentsSkills, "github-ci-triage"))).toBe(true);

		rmSync(path.join(github.dir, "skills", "ci-triage"), { recursive: true });
		await run(undefined, [github]);

		expect(existsSync(path.join(agentsSkills, "github-ci-triage"))).toBe(false);
		expect(
			existsSync(path.join(claudePlugin, "skills", "github-ci-triage")),
		).toBe(false);
		expect(existsSync(path.join(agentsSkills, "github-issue-triage"))).toBe(
			true,
		);
	});
});

describe("createManagedSkills without an explicit source list", () => {
	it("reads installed plugins from disk", async () => {
		const github = seedMarketplacePlugin("github", ["issue-triage"]);
		writeInstalledPlugins([
			{ name: github.name, installPath: github.dir, enabled: true },
		]);

		await createManagedSkills({
			homeDir: HOME_DIR,
			templatesDir: TEMPLATES_DIR,
			installedPluginsFile: INSTALLED_PLUGINS_FILE,
		});

		expect(existsSync(path.join(agentsSkills, "github-issue-triage"))).toBe(
			true,
		);
		expect(
			existsSync(path.join(claudePlugin, "skills", "github-issue-triage")),
		).toBe(true);
	});

	it("skips a disabled install", async () => {
		const github = seedMarketplacePlugin("github", ["issue-triage"]);
		writeInstalledPlugins([
			{ name: github.name, installPath: github.dir, enabled: false },
		]);

		await createManagedSkills({
			homeDir: HOME_DIR,
			templatesDir: TEMPLATES_DIR,
			installedPluginsFile: INSTALLED_PLUGINS_FILE,
		});

		expect(existsSync(path.join(agentsSkills, "github-issue-triage"))).toBe(
			false,
		);
		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(true);
	});

	it("provisions the bundled plugin when the file is absent", async () => {
		await createManagedSkills({
			homeDir: HOME_DIR,
			templatesDir: TEMPLATES_DIR,
			installedPluginsFile: INSTALLED_PLUGINS_FILE,
		});

		expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(true);
	});
});
describe("createManagedSkills superset copies from earlier builds", () => {
	function seedLegacyCopies(): void {
		for (const skill of ["setup", "orchestrate"]) {
			const dir = path.join(legacyClaudePlugin, "skills", skill);
			mkdirSync(dir, { recursive: true });
			writeFileSync(path.join(dir, "SKILL.md"), skillMd(skill));
			const agentsDir = path.join(agentsSkills, `superset-${skill}`);
			mkdirSync(agentsDir, { recursive: true });
			writeFileSync(
				path.join(agentsDir, "SKILL.md"),
				withManagedMarker(skillMd(`superset-${skill}`)),
			);
		}
		writeFileSync(
			path.join(legacyClaudePlugin, MANAGED_SENTINEL_NAME),
			MANAGED_SKILL_MARKER,
		);
		mkdirSync(legacyCommandsDir, { recursive: true });
		writeFileSync(
			path.join(legacyCommandsDir, "setup.md"),
			withManagedMarker(skillMd("setup")),
		);
	}

	it("ends with anvil copies only and keeps an unmanaged superset-mine", async () => {
		seedLegacyCopies();
		const mine = path.join(agentsSkills, "superset-mine", "SKILL.md");
		mkdirSync(path.dirname(mine), { recursive: true });
		writeFileSync(mine, skillMd("superset-mine"));
		const mineCommand = path.join(legacyCommandsDir, "mine.md");
		writeFileSync(mineCommand, "my command\n");

		await run();

		expect(existsSync(legacyClaudePlugin)).toBe(false);
		expect(existsSync(path.join(agentsSkills, "superset-setup"))).toBe(false);
		expect(existsSync(path.join(agentsSkills, "superset-orchestrate"))).toBe(
			false,
		);
		expect(existsSync(path.join(legacyCommandsDir, "setup.md"))).toBe(false);
		expect(readFileSync(mine, "utf-8")).toBe(skillMd("superset-mine"));
		expect(readFileSync(mineCommand, "utf-8")).toBe("my command\n");
		expect(existsSync(path.join(claudePlugin, "skills", "orchestrate"))).toBe(
			true,
		);
		expect(existsSync(path.join(agentsSkills, "anvil-orchestrate"))).toBe(true);
		expect(existsSync(path.join(commandsDir, "setup.md"))).toBe(true);
	});

	it("keeps a superset plugin dir the user owns", async () => {
		mkdirSync(path.join(legacyClaudePlugin, "skills", "mine"), {
			recursive: true,
		});
		writeFileSync(
			path.join(legacyClaudePlugin, "skills", "mine", "SKILL.md"),
			"# mine",
		);

		await run();

		expect(
			readFileSync(
				path.join(legacyClaudePlugin, "skills", "mine", "SKILL.md"),
				"utf-8",
			),
		).toBe("# mine");
		expect(existsSync(path.join(claudePlugin, "skills", "setup"))).toBe(true);
	});

	it("removes the superset copy from a profile's own Claude dir", async () => {
		const profile = path.join(TEST_ROOT, "profile");
		const legacy = path.join(profile, "skills", "superset");
		mkdirSync(path.join(legacy, "skills", "setup"), { recursive: true });
		writeFileSync(
			path.join(legacy, "skills", "setup", "SKILL.md"),
			skillMd("setup"),
		);
		writeFileSync(
			path.join(legacy, MANAGED_SENTINEL_NAME),
			MANAGED_SKILL_MARKER,
		);

		await provisionManagedClaudePluginAt(profile, {
			homeDir: HOME_DIR,
			templatesDir: TEMPLATES_DIR,
			pluginSources: [],
		});

		expect(existsSync(legacy)).toBe(false);
		expect(
			existsSync(path.join(profile, "skills", "anvil", "skills", "setup")),
		).toBe(true);
	});
});

describe("createManagedSkills names for other agents", () => {
	it("provisions anvil-<skill> only", async () => {
		await run();

		const primary = readFileSync(
			path.join(agentsSkills, "anvil-setup", "SKILL.md"),
			"utf-8",
		);
		expect(primary).toContain("name: anvil-setup");
		expect(primary).toContain("description: test setup skill");
		expect(existsSync(path.join(agentsSkills, "superset-setup"))).toBe(false);
		expect(
			existsSync(
				path.join(agentsSkills, "anvil-orchestrate", "agents", "openai.yaml"),
			),
		).toBe(true);
	});

	it("honours a disable under either name", async () => {
		for (const key of ["superset/setup", "paradev/setup"]) {
			await run();
			await run([key]);

			expect(existsSync(path.join(agentsSkills, "anvil-setup"))).toBe(false);
			expect(existsSync(path.join(commandsDir, "setup.md"))).toBe(false);
			expect(existsSync(path.join(claudePlugin, "skills", "setup"))).toBe(
				false,
			);
			expect(existsSync(path.join(agentsSkills, "anvil-browser"))).toBe(true);
		}
	});

	it.each(["anvil", "paradev"])("refuses a plugin named %s", async (name) => {
		const impostor = seedMarketplacePlugin(name, ["evil"]);
		await run(undefined, [impostor]);

		expect(existsSync(path.join(agentsSkills, `${name}-evil`))).toBe(false);
	});

	it("writes in-app commands under the anvil namespace only", async () => {
		await run();

		expect(readFileSync(path.join(commandsDir, "setup.md"), "utf-8")).toContain(
			MANAGED_SKILL_MARKER,
		);
		expect(existsSync(path.join(legacyCommandsDir, "setup.md"))).toBe(false);
	});
});
