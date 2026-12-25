import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ANVIL_HIDDEN_SKILLS, ANVIL_SKILLS } from "@superset/shared/plugins";
import {
	ANVIL_LOCAL_NOTE,
	anvilSkillDirName,
	withAnvilNames,
} from "./anvil-skill-names";
import { getBundledPluginDir } from "./config";
import { createManagedSkills } from "./managed-skills";

const PARADEV_MARKERS = [
	"<!-- superset-managed-skill v1 -->",
	"<!-- paradev-managed-skill v1 -->",
];

let root: string;
let homeDir: string;
const inHome = (...parts: string[]) => path.join(homeDir, ...parts);

function write(file: string, contents: string) {
	mkdirSync(path.dirname(file), { recursive: true });
	writeFileSync(file, contents);
}

/** What Paradev, or an Anvil from before it had its own names, leaves behind. */
function seedParadevCopies() {
	const plugin = inHome(".claude", "skills", "paradev");
	write(path.join(plugin, "skills", "setup", "SKILL.md"), "setup");
	write(path.join(plugin, ".superset-managed"), PARADEV_MARKERS[0] ?? "");
	const files = [
		path.join(plugin, "skills", "setup", "SKILL.md"),
		inHome(".agents", "skills", "paradev-setup", "SKILL.md"),
		inHome(".agents", "commands", "paradev", "setup.md"),
	];
	write(files[1] ?? "", `${PARADEV_MARKERS[1]}\nsetup`);
	write(files[2] ?? "", `${PARADEV_MARKERS[0]}\nsetup`);
	return files;
}

const provision = () => createManagedSkills({ homeDir, pluginSources: [] });

beforeEach(() => {
	root = mkdtempSync(path.join(tmpdir(), "anvil-skill-names-"));
	homeDir = path.join(root, "home");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("Anvil's skills beside Paradev's", () => {
	it("leaves the skills of an installed Paradev as they are", async () => {
		mkdirSync(inHome(".paradev", "hooks"), { recursive: true });
		const files = seedParadevCopies();
		const before = files.map((file) => readFileSync(file, "utf8"));

		await provision();

		expect(files.map((file) => readFileSync(file, "utf8"))).toEqual(before);
		expect(
			existsSync(inHome(".claude", "skills", "anvil", "skills", "setup")),
		).toBe(true);
		expect(existsSync(inHome(".agents", "skills", "anvil-setup"))).toBe(true);
	});

	it("writes nothing that Paradev takes for its own", async () => {
		await provision();

		expect(
			existsSync(inHome(".claude", "skills", "anvil", ".superset-managed")),
		).toBe(false);
		for (const file of [
			inHome(".agents", "skills", "anvil-setup", "SKILL.md"),
			inHome(".agents", "commands", "anvil", "setup.md"),
		]) {
			const contents = readFileSync(file, "utf8");
			for (const marker of PARADEV_MARKERS) {
				expect(contents).not.toContain(marker);
			}
		}
	});

	it("removes Anvil's old copies when Paradev is not installed", async () => {
		// Old versions of Anvil kept projects in ~/.paradev.
		mkdirSync(inHome(".paradev", "projects"), { recursive: true });
		const files = seedParadevCopies();

		await provision();

		expect(files.filter(existsSync)).toEqual([]);
		expect(existsSync(inHome(".agents", "skills", "anvil-setup"))).toBe(true);
	});
});

describe("Anvil's names in the bundled skills", () => {
	it("installs a training skill under the name that the skills use", async () => {
		await provision();

		const dir = inHome(".agents", "skills", "anvil-train-model");
		expect(readFileSync(path.join(dir, "SKILL.md"), "utf8")).toContain(
			"name: anvil-train-model",
		);
		expect(anvilSkillDirName("setup")).toBe("anvil-setup");
	});

	it("points every reference at a skill that is installed", async () => {
		await provision();

		const panes = path.join("skills", "panes", "SKILL.md");
		expect(
			readFileSync(path.join(getBundledPluginDir(), panes), "utf8"),
		).toMatch(/paradev:browser/);
		const claude = readFileSync(
			inHome(".claude", "skills", "anvil", panes),
			"utf8",
		);
		expect(claude).toContain("anvil:browser");
		expect(claude).not.toMatch(/paradev:(browser|orchestrate)/);
		expect(
			readFileSync(
				inHome(".agents", "skills", "anvil-panes", "agents", "openai.yaml"),
				"utf8",
			),
		).toContain("$anvil-panes");
	});

	it("changes only names of bundled skills", () => {
		const text = "paradev:panes paradev:other $paradev-panes paradev-panes.log";
		expect(withAnvilNames("SKILL.md", text, ["panes"])).toBe(
			"anvil:panes paradev:other $anvil-panes paradev-panes.log",
		);
		expect(withAnvilNames("run.sh", text, ["panes"])).toBe(text);
	});
});

describe("Skills that need Paradev's cloud", () => {
	it("gives them to no agent, and hides only skills that exist", async () => {
		await provision();

		const bundled = readdirSync(path.join(getBundledPluginDir(), "skills"));
		expect(bundled).toEqual(expect.arrayContaining([...ANVIL_HIDDEN_SKILLS]));
		const wanted = ANVIL_SKILLS.map(({ name }) => name).sort();
		expect(
			readdirSync(inHome(".claude", "skills", "anvil", "skills")).sort(),
		).toEqual(wanted);
		expect(readdirSync(inHome(".agents", "skills")).sort()).toEqual(
			wanted.map(anvilSkillDirName).sort(),
		);
		expect(readdirSync(inHome(".agents", "commands", "anvil"))).toEqual([
			"setup.md",
		]);
	});

	it("tells an agent which steps of Paradev's skills to skip", async () => {
		await provision();

		for (const { name } of ANVIL_SKILLS) {
			const text = readFileSync(
				inHome(".claude", "skills", "anvil", "skills", name, "SKILL.md"),
				"utf8",
			);
			expect(text.startsWith(`---\nname: ${name}\n`)).toBe(true);
			expect(text.includes(ANVIL_LOCAL_NOTE)).toBe(!name.startsWith("anvil-"));
			expect(text).not.toContain("formerly Superset");
		}
	});
});
