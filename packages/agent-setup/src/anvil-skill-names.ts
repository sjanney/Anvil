import fs from "node:fs";
import path from "node:path";

/**
 * Paradev removes each folder that has its own marker and that it did not write.
 * Anvil's marks must never contain Paradev's, or it deletes Anvil's skills.
 */
export const ANVIL_SKILL_MARKER = "<!-- anvil-managed-skill v1 -->";
export const ANVIL_SENTINEL_NAME = ".anvil-managed";
export const ANVIL_NAMESPACE = "anvil";

const PARADEV_MARKERS = [
	"<!-- superset-managed-skill v1 -->",
	"<!-- paradev-managed-skill v1 -->",
];
const PARADEV_SENTINEL_NAME = ".superset-managed";
const PARADEV_HOMES = [".paradev", ".superset"];

export interface OwnedMarks {
	markers: readonly string[];
	sentinels: readonly string[];
}

/**
 * Anvil used Paradev's marks before it had its own. Files with those marks are
 * old copies of Anvil only if this machine has no Paradev. A `.paradev` folder
 * alone does not prove one: old versions of Anvil kept projects there.
 */
export function ownedMarks(homeDir: string): OwnedMarks {
	const hasParadev = PARADEV_HOMES.some((home) =>
		fs.existsSync(path.join(homeDir, home, "hooks")),
	);
	return hasParadev
		? { markers: [ANVIL_SKILL_MARKER], sentinels: [ANVIL_SENTINEL_NAME] }
		: {
				markers: [ANVIL_SKILL_MARKER, ...PARADEV_MARKERS],
				sentinels: [ANVIL_SENTINEL_NAME, PARADEV_SENTINEL_NAME],
			};
}

/** `anvil-train-model` keeps its name, because the skills use it for each other. */
export function anvilSkillDirName(skillName: string): string {
	return skillName.startsWith(`${ANVIL_NAMESPACE}-`)
		? skillName
		: `${ANVIL_NAMESPACE}-${skillName}`;
}

/** Paradev's skills also describe its cloud. The bundle stays the same for merges, so each copy says what to skip. */
export const ANVIL_LOCAL_NOTE =
	"> **In Anvil:** Anvil runs on this machine. It has no sign-in, Pages, automations, cloud workspaces or Paradev connector, so skip every step that needs one. `anvil` and `paradev` are the same command. To update it, update the app.";

function withLocalNote(contents: string): string {
	const end = contents.startsWith("---\n")
		? contents.indexOf("\n---\n", 4)
		: -1;
	if (end === -1) return contents;
	const name = /^name: *(.+)$/m.exec(contents.slice(0, end))?.[1];
	if (!name || name.startsWith(`${ANVIL_NAMESPACE}-`)) return contents;
	const bodyAt = end + "\n---\n".length;
	return `${contents.slice(0, bodyAt)}\n${ANVIL_LOCAL_NOTE}\n${contents.slice(bodyAt)}`;
}

const TEXT_FILE = /\.(md|ya?ml)$/;
const MANIFESTS = new Set([
	"plugin.json",
	path.join(".claude-plugin", "plugin.json"),
]);

/**
 * The bundle keeps Paradev's names, for merges. This gives a copy Anvil's names:
 * the plugin itself, and each `paradev:<skill>` or `$paradev-<skill>` in its text.
 */
export function withAnvilNames(
	relativePath: string,
	contents: string,
	skillNames: readonly string[],
): string {
	if (MANIFESTS.has(relativePath)) {
		const manifest = { ...JSON.parse(contents), name: ANVIL_NAMESPACE };
		return `${JSON.stringify(manifest, null, "\t")}\n`;
	}
	if (!TEXT_FILE.test(relativePath)) return contents;
	const named = contents.replaceAll("Paradev (formerly Superset)", "Anvil");
	return withLocalNote(named).replace(
		/(paradev:|\$paradev-)([a-z0-9]+(?:-[a-z0-9]+)*)/g,
		(found, prefix: string, skill: string) => {
			if (!skillNames.includes(skill)) return found;
			return prefix === "paradev:"
				? `${ANVIL_NAMESPACE}:${skill}`
				: `$${anvilSkillDirName(skill)}`;
		},
	);
}
