#!/usr/bin/env bun

import { repoRoot, syncUnified, writeVersion } from "./lib.ts";

const version = process.argv[2] ?? "";
if (!/^\d+\.\d+\.\d+$/.test(version)) {
	console.error("Usage: set-version.ts MAJOR.MINOR.PATCH");
	process.exit(1);
}
const root = await repoRoot();
await writeVersion(root, "apps/desktop", version);
await syncUnified(root, version);
console.log(`Set the desktop, host-service and cli version to ${version}`);
