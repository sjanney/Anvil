#!/usr/bin/env bun

import { resolve } from "node:path";
import { syncUnified, writeVersion } from "./lib.ts";

const version = process.argv[2] ?? "";
if (!/^\d+\.\d+\.\d+$/.test(version)) {
	console.error("Usage: set-version.ts MAJOR.MINOR.PATCH");
	process.exit(1);
}
// Not from git: it refuses to read the checkout inside the Linux build container.
const root = resolve(import.meta.dir, "../..");
await writeVersion(root, "apps/desktop", version);
await syncUnified(root, version);
console.log(`Set the desktop, host-service and cli version to ${version}`);
