import { expect, test } from "bun:test";
import { join } from "node:path";

function plan(input: {
	VERSION: string;
	REF?: string;
	RELEASES?: string;
	CURRENT?: string;
}) {
	const { exitCode, stdout, stderr } = Bun.spawnSync(
		["bash", join(import.meta.dir, "plan-release.sh")],
		{
			env: {
				PATH: process.env.PATH,
				REF: "refs/heads/main",
				RELEASES: "desktop-v2.0.22\ndesktop-v2.0.9",
				CURRENT: "2.0.21",
				...input,
			},
		},
	);
	return exitCode === 0 ? stdout.toString() : stderr.toString();
}

test("an empty version makes a test build from any branch", () => {
	expect(plan({ VERSION: "", REF: "refs/heads/x" })).toBe("build=true\n");
});

test("a newer version from main is a release", () => {
	expect(plan({ VERSION: "2.0.30" })).toBe(
		"build=true\ntag=desktop-v2.0.30\nversion=2.0.30\n",
	);
});

test("refuses a branch, an old version, a used version and a typing error", () => {
	expect(plan({ VERSION: "2.0.30", REF: "refs/heads/x" })).toContain(
		"Release from main",
	);
	expect(plan({ VERSION: "2.0.3" })).toContain("must be 2.0.22 or higher");
	expect(plan({ VERSION: "2.0.22" })).toContain("exists");
	expect(plan({ VERSION: "2.0.30; id" })).toContain("must look like");
});
