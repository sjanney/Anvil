#!/usr/bin/env bun
/**
 * The checks of a pull request. CI runs this file too, so a check that passes here
 * passes there.
 *
 *   bun run check                  every check
 *   bun run check --changed        types and tests only of packages that changed since main
 *   bun run check static test      only the named groups
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Glob } from "bun";

const ROOT = resolve(import.meta.dir, "..");
const LOGS = join(ROOT, "plans/local/check");
const LOCALES = join(ROOT, "packages/i18n/locales");
const MAX_FILE_BYTES = 15_000_000;

/** Paradev's sites, mobile app and cloud sandbox: Anvil does not run them. */
const NOT_TESTED = ["marketing", "docs", "web", "mobile", "sandbox"].map(
	(name) => `--filter=!@superset/${name}`,
);

interface Result {
	ok: boolean;
	output: string;
}
interface Check {
	name: string;
	run: () => Promise<Result>;
}

const args = process.argv.slice(2);
const affected = args.includes("--changed") ? ["--affected"] : [];
const isCi = Boolean(process.env.CI);

/** An agent's terminal sets variables of the app, and some tests fail with them. */
const env = Object.fromEntries(
	Object.entries(process.env).filter(
		([name]) =>
			!/^(SUPERSET|PARADEV|ANVIL)_/.test(name) &&
			name !== "ORGANIZATION_ID" &&
			name !== "ELECTRON_RUN_AS_NODE",
	),
);

async function exec(command: string[]): Promise<Result> {
	const child = Bun.spawn(command, {
		cwd: ROOT,
		env,
		stdin: "ignore",
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr, status] = await Promise.all([
		new Response(child.stdout).text(),
		new Response(child.stderr).text(),
		child.exited,
	]);
	return { ok: status === 0, output: `${stdout}\n${stderr}` };
}

/** Clearest first: a test that passes can print "error:" too. */
const FAILURE_LINES = [
	/\(fail\)|^ FAIL |\berror TS\d+|^Failed:/,
	/\berror\b[:[]/,
];

function failureLines(output: string): string {
	const lines = output.split("\n");
	for (const pattern of FAILURE_LINES) {
		const named = lines.filter((line) => pattern.test(line));
		if (named.length) return named.slice(0, 40).join("\n");
	}
	return output.trimEnd().slice(-4000);
}

const command = (name: string, ...parts: string[]): Check => ({
	name,
	run: () => exec(parts),
});

function catalogs() {
	const hash = createHash("sha256");
	for (const file of [...new Glob("*/messages.po").scanSync(LOCALES)].sort()) {
		hash.update(file).update(readFileSync(join(LOCALES, file)));
	}
	return hash.digest("hex");
}

const translations: Check = {
	name: "translations",
	run: async () => {
		const before = catalogs();
		const result = await exec(["bun", "run", "check:i18n"]);
		if (!result.ok || catalogs() === before) return result;
		return {
			ok: false,
			output: `${result.output}\nThe catalogs were out of date. They are regenerated now: commit packages/i18n/locales.`,
		};
	},
};

const fileSizes: Check = {
	name: "file sizes",
	run: async () => {
		const { ok, output } = await exec(["git", "ls-tree", "-r", "-l", "HEAD"]);
		const large = output
			.split("\n")
			.filter((line) => Number(line.split(/\s+/)[3]) > MAX_FILE_BYTES);
		return {
			ok: ok && large.length === 0,
			output: `Files over 15 MB:\n${large.join("\n")}`,
		};
	},
};

/** The checks of one stage run side by side. A stage waits for the one before it. */
const GROUPS: Record<string, Check[][]> = {
	static: [
		[
			command("package versions", "bunx", "sherif"),
			command("lint", "bun", "run", "lint"),
			command("plugins", "bun", "run", "check:plugins"),
			command("CLI and MCP parity", "bun", "run", "check:tool-parity"),
			command("release scripts", "bun", "run", "check:release"),
			fileSizes,
		],
		[translations],
	],
	typecheck: [[command("types", "bun", "run", "typecheck", ...affected)]],
	test: [
		[
			command(
				"tests",
				...["bun", "x", "turbo", "test", "--continue", "--concurrency=2"],
				...["--log-order=grouped", ...affected, ...NOT_TESTED],
			),
		],
		[
			command(
				"no outside requests",
				...["bun", "run", "--cwd", "apps/anvil-local", "check:requests"],
			),
		],
	],
	stories: [[command("stories", "bun", "run", "test:stories")]],
};

const named = args.filter((arg) => arg !== "--changed");
const unknown = named.filter((name) => !(name in GROUPS));
if (unknown.length) {
	console.error(
		`Unknown: ${unknown.join(", ")}. Use --changed, ${Object.keys(GROUPS).join(", ")}.`,
	);
	process.exit(2);
}

mkdirSync(LOGS, { recursive: true });
const failed: string[] = [];
for (const name of named.length ? named : Object.keys(GROUPS)) {
	for (const stage of GROUPS[name] ?? []) {
		await Promise.all(
			stage.map(async (check) => {
				const startedAt = performance.now();
				const { ok, output } = await check.run();
				const seconds = ((performance.now() - startedAt) / 1000).toFixed(0);
				const log = join(LOGS, `${check.name.replaceAll(" ", "-")}.log`);
				writeFileSync(log, output);
				console.log(`${ok ? "ok  " : "FAIL"}  ${check.name}  ${seconds}s`);
				if (ok) return;
				failed.push(check.name);
				console.log(isCi ? output : failureLines(output));
				if (!isCi) console.log(`Full output: ${log}`);
			}),
		);
	}
}
if (failed.length) {
	console.error(`\nFailed: ${failed.join(", ")}`);
	process.exit(1);
}
