import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findLocalHost } from "./local";

const cleanups: string[] = [];
afterEach(() => {
	for (const directory of cleanups.splice(0))
		rmSync(directory, { recursive: true, force: true });
});

function anvilCopy({ running }: { running: boolean }) {
	const dataDir = mkdtempSync(join(tmpdir(), "anvil-copy-"));
	cleanups.push(dataDir);
	const host = join(dataDir, "desktop", "host", "org");
	mkdirSync(host, { recursive: true });
	writeFileSync(
		join(host, "manifest.json"),
		JSON.stringify({ pid: running ? process.pid : 0, organizationId: "org" }),
	);
	return dataDir;
}

test("a terminal's command reaches the copy of Anvil that owns the terminal", () => {
	const dataDir = anvilCopy({ running: true });
	expect(findLocalHost(undefined, { ANVIL_LOCAL_DATA_DIR: dataDir })).toEqual({
		organizationId: "org",
		home: join(dataDir, "desktop"),
	});
});

test("it does not use another running copy when its own is closed", () => {
	const closed = anvilCopy({ running: false });
	const other = join(anvilCopy({ running: true }), "desktop");
	const appHome = process.env.SUPERSET_HOME_DIR;
	process.env.SUPERSET_HOME_DIR = other;
	try {
		expect(() =>
			findLocalHost(undefined, { ANVIL_LOCAL_DATA_DIR: closed }),
		).toThrow("Anvil's local host is not running");
	} finally {
		if (appHome === undefined) delete process.env.SUPERSET_HOME_DIR;
		else process.env.SUPERSET_HOME_DIR = appHome;
	}
});
