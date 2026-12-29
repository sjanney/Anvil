#!/usr/bin/env bun
/**
 * Checks that the website shows a version before it is released.
 *
 *   bun scripts/release/check-site.ts <version>
 */
import { join } from "node:path";
import { RELEASES } from "../../apps/anvil-site/releases.ts";

const SITE = join(import.meta.dir, "../../apps/anvil-site");

export function siteProblems(
	version: string,
	{ versions, pages }: { versions: string[]; pages: Map<string, string> },
) {
	if (!versions.includes(version))
		return [`apps/anvil-site/releases.ts has no entry for ${version}`];
	const problems: string[] = [];
	if (versions[0] !== version)
		problems.push(`${version} is not the first entry in releases.ts`);
	const id = `v${version.replaceAll(".", "-")}`;
	for (const [name, html] of pages)
		if (!html.includes(`${id}"`))
			problems.push(
				`${name} does not show ${version}. Run bun apps/anvil-site/build.ts`,
			);
	return problems;
}

if (import.meta.main) {
	const version = process.argv[2];
	if (!version) {
		console.error("Usage: check-site.ts <version>");
		process.exit(2);
	}
	const pages = new Map<string, string>();
	for (const name of ["releases.html", "index.html", "roadmap.html"])
		pages.set(name, await Bun.file(join(SITE, name)).text());
	const versions = RELEASES.map((release) => release.version);
	const problems = siteProblems(version, { versions, pages });
	for (const problem of problems) console.error(`::error::${problem}`);
	if (problems.length) process.exit(1);
	console.log(`The website shows ${version}`);
}
