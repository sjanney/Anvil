#!/usr/bin/env bun
/**
 * Opens a packaged Anvil the way a user does, and fails when it does not work:
 *
 *   bun scripts/smoke-app.ts <executable> [--upgrade-from <older executable>] [--out folder]
 *
 * It opens a window, trains a small model, quits without leaving a process, and opens
 * again with the same data. With --upgrade-from, the older release makes the data first
 * and is killed, so this also covers its migrations and its stale lock.
 *
 * The packaged app has one fixed port, so quit your own Anvil first.
 */
import { spawn, spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	openSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { ANVIL_BACKEND_URL } from "../apps/desktop/src/shared/anvil-backend.ts";
import {
	hostIsRunning,
	killProcessesWithData,
	processesWithData,
} from "./anvil-app/processes.ts";

const OPEN_TIMEOUT_MS = 120_000;
const QUIT_TIMEOUT_MS = 30_000;
const LEFT_TIMEOUT_MS = 10_000;
const RUN_TIMEOUT_MS = 180_000;
/** In the sidebar of the first screen, so it shows only after sign-in and routing. */
const DRAWN_TEXT = /\bRuns\b/;

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		"upgrade-from": { type: "string" },
		out: { type: "string", default: "plans/local/smoke-app" },
	},
});
const [executable] = positionals;
if (!executable) {
	console.error("Usage: smoke-app.ts <executable> [--upgrade-from <older>]");
	process.exit(2);
}

const out = resolve(values.out);
const root = mkdtempSync(join(tmpdir(), "anvil-smoke-"));
const dataDir = join(root, "data");
const home = join(root, "home");
mkdirSync(home);
mkdirSync(out, { recursive: true });

const env = {
	PATH: process.env.PATH,
	USER: process.env.USER,
	SHELL: process.env.SHELL,
	TMPDIR: process.env.TMPDIR,
	DISPLAY: process.env.DISPLAY,
	XAUTHORITY: process.env.XAUTHORITY,
	LANG: "en_US.UTF-8",
	HOME: home,
	ANVIL_LOCAL_DATA_DIR: dataDir,
};

const apiAnswers = () =>
	fetch(ANVIL_BACKEND_URL, { signal: AbortSignal.timeout(2000) }).then(
		() => true,
		() => false,
	);

async function until(
	what: string,
	timeoutMs: number,
	isDone: () => boolean | Promise<boolean>,
) {
	const startedAt = Date.now();
	while (!(await isDone())) {
		if (Date.now() - startedAt > timeoutMs)
			throw new Error(`${what}: not within ${timeoutMs / 1000} s`);
		await Bun.sleep(500);
	}
	const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
	console.log(`ok    ${what}  ${seconds}s`);
}

async function open(app: string, name: string, hasReport = true) {
	const report = join(out, name);
	rmSync(report, { recursive: true, force: true });
	mkdirSync(report, { recursive: true });
	const log = openSync(join(report, "app.log"), "w");
	const args = [`--user-data-dir=${join(root, "profile")}`, "--lang=en-US"];
	if (process.platform === "linux") args.push("--no-sandbox");
	const child = spawn(app, args, {
		env: { ...env, ANVIL_SMOKE_REPORT: report },
		stdio: ["ignore", log, log],
	});
	child.on("error", (error) => console.error(error));
	const isAlive = () => {
		if (child.exitCode === null && child.signalCode === null) return;
		throw new Error(`${name}: the app stopped by itself`);
	};
	await until(`${name}: backend and host answer`, OPEN_TIMEOUT_MS, async () => {
		isAlive();
		return hostIsRunning(dataDir) && (await apiAnswers());
	});
	if (hasReport)
		await until(`${name}: window is drawn`, OPEN_TIMEOUT_MS, () => {
			isAlive();
			try {
				return DRAWN_TEXT.test(
					readFileSync(join(report, "window.txt"), "utf8"),
				);
			} catch {
				return false;
			}
		});
	return child;
}

function anvil(...args: string[]) {
	const { status, stdout, stderr } = spawnSync(
		join(dataDir, "desktop", "bin", "anvil"),
		[...args, "--json"],
		{ env, encoding: "utf8", timeout: RUN_TIMEOUT_MS },
	);
	if (status !== 0)
		throw new Error(`anvil ${args.join(" ")} failed:\n${stdout}\n${stderr}`);
	return JSON.parse(stdout);
}

interface RunRow {
	spec: { name: string };
	status: string;
}

async function train(name: string) {
	anvil("run", "starter", "--name", name);
	// Older releases have no "run wait".
	await until(`${name} is trained`, RUN_TIMEOUT_MS, () => {
		const runs: RunRow[] = anvil("run", "list");
		const status = runs.find(({ spec }) => spec.name === name)?.status;
		if (status === "failed" || status === "interrupted")
			throw new Error(`${name} ended as ${status}`);
		return status === "succeeded";
	});
}

function requireRuns(names: string[]) {
	const runs: RunRow[] = anvil("run", "list");
	const missing = names.filter(
		(name) =>
			!runs.some((run) => run.spec.name === name && run.status === "succeeded"),
	);
	if (missing.length) throw new Error(`Lost runs: ${missing.join(", ")}`);
	if (names.length) console.log(`ok    kept ${names.join(", ")}`);
}

async function quit(child: ReturnType<typeof spawn>, name: string) {
	child.kill("SIGUSR2");
	await until(`${name}: quits`, QUIT_TIMEOUT_MS, () => child.exitCode !== null);
	if (child.exitCode !== 0)
		throw new Error(`${name}: exit code ${child.exitCode}`);
	let left = processesWithData(dataDir);
	await until(`${name}: leaves no process`, LEFT_TIMEOUT_MS, () => {
		// Terminals stay open on purpose while the app is closed.
		left = processesWithData(dataDir).filter(
			({ command }) => !command.includes("pty-daemon"),
		);
		return left.length === 0;
	}).catch((error) => {
		throw new Error(
			`${error.message}\n${left.map(({ pid, command }) => `${pid} ${command}`).join("\n")}`,
		);
	});
}

try {
	if (await apiAnswers())
		throw new Error("Another Anvil is open. Quit it, then try again.");
	const runs: string[] = [];
	const older = values["upgrade-from"];
	if (older) {
		// 2.0.30 and older cannot make the starter project without a Git name.
		const gitConfig = join(home, ".gitconfig");
		writeFileSync(
			gitConfig,
			"[user]\n\tname = Smoke\n\temail = smoke@localhost\n",
		);
		await open(older, "older release", false);
		await train("Older run");
		runs.push("Older run");
		await killProcessesWithData(dataDir);
		rmSync(gitConfig);
	}
	const first = await open(executable, "first open");
	requireRuns(runs);
	await train("Smoke run");
	runs.push("Smoke run");
	await quit(first, "first open");
	const second = await open(executable, "second open");
	requireRuns(runs);
	await quit(second, "second open");
	console.log("PASS");
} catch (error) {
	console.error(`FAIL  ${error instanceof Error ? error.message : error}`);
	process.exitCode = 1;
} finally {
	await killProcessesWithData(dataDir);
	await Bun.$`cp ${join(dataDir, "backend.log")} ${out}`.nothrow().quiet();
	rmSync(root, { recursive: true, force: true, maxRetries: 5 });
}
