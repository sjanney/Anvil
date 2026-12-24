import { afterEach, beforeEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkAssets } from "./check-assets.ts";

const VERSION = "2.0.30";
let folder: string;

function manifest(name: string, files: string[], version = VERSION) {
	const entries = files.map((url) => ({
		url,
		sha512: createHash("sha512").update(url).digest("base64"),
		size: url.length,
	}));
	writeFileSync(
		join(folder, name),
		JSON.stringify({ version, path: files[0], files: entries }),
	);
}

beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "anvil-assets-"));
	const mac = [`Anvil-${VERSION}-arm64-mac.zip`, `Anvil-${VERSION}-mac.zip`];
	const linux = [
		`anvil-${VERSION}-x86_64.AppImage`,
		`anvil-${VERSION}-amd64.deb`,
	];
	const stable = [
		"Anvil-arm64.dmg",
		"Anvil-x64.dmg",
		"Anvil-arm64-mac.zip",
		"Anvil-x64-mac.zip",
		"Anvil-x86_64.AppImage",
	];
	// Each file holds its own name.
	for (const name of [...mac, ...linux, ...stable])
		writeFileSync(join(folder, name), name);
	manifest("latest-mac.yml", mac);
	manifest("latest-linux.yml", linux);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

test("a complete release has no problems", async () => {
	expect(await checkAssets(folder, VERSION)).toEqual([]);
});

test("finds a file that is not the one in the manifest", async () => {
	const name = `Anvil-${VERSION}-mac.zip`;
	writeFileSync(join(folder, name), name.toUpperCase());
	expect(await checkAssets(folder, VERSION)).toEqual([
		`${name} has another hash than latest-mac.yml says`,
	]);
});

test("finds a missing processor type and a manifest of another version", async () => {
	manifest("latest-mac.yml", [`Anvil-${VERSION}-arm64-mac.zip`], "2.0.21");
	expect(await checkAssets(folder, VERSION)).toEqual([
		"latest-mac.yml is for 2.0.21, not 2.0.30",
		`latest-mac.yml does not list Anvil-${VERSION}-mac.zip`,
	]);
});

test("finds a missing download link", async () => {
	rmSync(join(folder, "Anvil-x64.dmg"));
	expect(await checkAssets(folder, VERSION)).toEqual([
		"Anvil-x64.dmg is missing",
	]);
});
