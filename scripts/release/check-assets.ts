#!/usr/bin/env bun
/**
 * Checks the files of a release before anyone can download them. An installed app reads
 * only the manifests, so one wrong name or hash stops every update without a message.
 *
 *   bun scripts/release/check-assets.ts <folder> <version>
 */
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { YAML } from "bun";

/** The links in the README and on the website. */
const STABLE_NAMES = [
	"Anvil-arm64.dmg",
	"Anvil-x64.dmg",
	"Anvil-arm64-mac.zip",
	"Anvil-x64-mac.zip",
	"Anvil-x86_64.AppImage",
];

interface Manifest {
	version: string;
	path: string;
	files: { url: string; sha512: string; size: number }[];
}

async function sha512(path: string) {
	const hash = createHash("sha512");
	for await (const chunk of createReadStream(path)) hash.update(chunk);
	return hash.digest("base64");
}

export async function checkAssets(folder: string, version: string) {
	const problems: string[] = [];
	const needed = {
		"latest-mac.yml": [
			`Anvil-${version}-arm64-mac.zip`,
			`Anvil-${version}-mac.zip`,
		],
		"latest-linux.yml": [
			`anvil-${version}-x86_64.AppImage`,
			`anvil-${version}-amd64.deb`,
		],
	};
	for (const [name, updates] of Object.entries(needed)) {
		const path = join(folder, name);
		if (!existsSync(path)) {
			problems.push(`${name} is missing`);
			continue;
		}
		const manifest = YAML.parse(await Bun.file(path).text()) as Manifest;
		if (manifest.version !== version)
			problems.push(`${name} is for ${manifest.version}, not ${version}`);
		const listed = manifest.files.map(({ url }) => url);
		for (const file of [...updates, manifest.path])
			if (!listed.includes(file))
				problems.push(`${name} does not list ${file}`);
		for (const { url, size, sha512: expected } of manifest.files) {
			const file = join(folder, url);
			if (!existsSync(file))
				problems.push(`${name} lists ${url}, which is missing`);
			else if (statSync(file).size !== size)
				problems.push(`${url} has another size than ${name} says`);
			else if ((await sha512(file)) !== expected)
				problems.push(`${url} has another hash than ${name} says`);
		}
	}
	const files = readdirSync(folder);
	for (const name of STABLE_NAMES)
		if (!files.includes(name)) problems.push(`${name} is missing`);
	return problems;
}

if (import.meta.main) {
	const [folder, version] = process.argv.slice(2);
	if (!folder || !version) {
		console.error("Usage: check-assets.ts <folder> <version>");
		process.exit(2);
	}
	const problems = await checkAssets(folder, version);
	for (const problem of problems) console.error(`::error::${problem}`);
	if (problems.length) process.exit(1);
	console.log(`The files of ${version} are complete`);
}
