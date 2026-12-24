#!/usr/bin/env bun
/**
 * Runs a second copy of Anvil from this checkout, with its own ports, data and home
 * folder, so an agent can prove a change without touching the user's app.
 * How to use it: .agents/skills/verify-anvil/SKILL.md.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	openSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const EVIDENCE = join(ROOT, "plans/local/verify-anvil");
const FLOWS = join(ROOT, ".agents/skills/verify-anvil/flows");
const COPY = join(
	tmpdir(),
	`anvil-verify-${createHash("sha256").update(ROOT).digest("hex").slice(0, 10)}`,
);
const STATE_FILE = join(COPY, "copy.json");
const LOG_FILE = join(COPY, "anvil.log");
const DATA_DIR = join(COPY, "data");
const HOME = join(COPY, "home");
const START_TIMEOUT_MS = 120_000;
const SEED_RUNS = ["Seed run A", "Seed run B"];
const STOP_TIMEOUT_MS = 10_000;
const TOOL_TIMEOUT_MS = 30_000;

const PASSED_ENV = [
	"PATH",
	"TMPDIR",
	"USER",
	"LANG",
	"SHELL",
	"DISPLAY",
	"XAUTHORITY",
	"ANTHROPIC_API_KEY",
	"CLAUDE_CODE_OAUTH_TOKEN",
	"OPENAI_API_KEY",
];

interface Copy {
	pid: number;
	apiPort: number;
	vitePort: number;
	debugPort: number;
}

class Failure extends Error {}

function env(extra: Record<string, string> = {}) {
	const passed = PASSED_ENV.flatMap((name) => {
		const value = process.env[name];
		return value ? [[name, value]] : [];
	});
	return {
		...Object.fromEntries(passed),
		HOME,
		ANVIL_LOCAL_DATA_DIR: DATA_DIR,
		...extra,
	};
}

function readCopy(): Copy | null {
	return existsSync(STATE_FILE)
		? JSON.parse(readFileSync(STATE_FILE, "utf8"))
		: null;
}

function requireCopy(): Copy {
	const copy = readCopy();
	if (!copy)
		throw new Failure("No copy is running. Run: bun run verify:anvil start");
	return copy;
}

function freePort(): Promise<number> {
	return new Promise((done, fail) => {
		const server = createServer();
		server.once("error", fail);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" && address ? address.port : 0;
			server.close(() => done(port));
		});
	});
}

/** The process that this script started, and not a later one with the same ID. */
function isOurs({ pid }: Copy) {
	const { stdout } = spawnSync("ps", ["-o", "command=", "-p", String(pid)], {
		encoding: "utf8",
	});
	return stdout.includes("dev:anvil");
}

/** Every process that belongs to the copy, also one that left its process group. */
function processesOfCopy(): number[] {
	const args = process.platform === "darwin" ? ["-axEww"] : ["axeww"];
	const { stdout } = spawnSync("ps", [...args, "-o", "pid=,command="], {
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	});
	return stdout
		.split("\n")
		.filter((line) => line.includes(`ANVIL_LOCAL_DATA_DIR=${DATA_DIR}`))
		.map((line) => Number.parseInt(line, 10))
		.filter((pid) => pid !== process.pid);
}

function hostIsRunning() {
	const root = join(DATA_DIR, "desktop", "host");
	if (!existsSync(root)) return false;
	return readdirSync(root).some((id) => {
		const file = join(root, id, "manifest.json");
		if (!existsSync(file)) return false;
		try {
			process.kill(JSON.parse(readFileSync(file, "utf8")).pid, 0);
			return true;
		} catch {
			return false;
		}
	});
}

async function check(copy: Copy) {
	const answers = async (url: string) =>
		fetch(url, { signal: AbortSignal.timeout(2000) }).catch(() => null);
	const pages = await answers(`http://127.0.0.1:${copy.debugPort}/json/list`)
		.then((response) => response?.json())
		.catch(() => null);
	return {
		"process of this checkout": isOurs(copy),
		"local API": (await answers(`http://127.0.0.1:${copy.apiPort}/`)) !== null,
		"window of this checkout":
			Array.isArray(pages) &&
			pages.some(
				({ type, url }) =>
					type === "page" && url.includes(`localhost:${copy.vitePort}/`),
			),
		"host service": hostIsRunning(),
	};
}

function anvil(
	args: string[],
	stdio: "inherit" | "pipe" = "inherit",
	extra: Record<string, string> = {},
) {
	return spawnSync(join(DATA_DIR, "desktop", "bin", "anvil"), args, {
		cwd: ROOT,
		env: env(extra),
		stdio,
		encoding: "utf8",
	});
}

/** Signs the CLI in to this copy's own API, as a terminal in the app is. */
async function cliSession(copy: Copy) {
	const origin = `http://127.0.0.1:${copy.apiPort}`;
	const secrets = JSON.parse(
		readFileSync(join(DATA_DIR, "secrets.json"), "utf8"),
	);
	const response = await fetch(`${origin}/anvil/local/session`, {
		method: "POST",
		headers: { "x-anvil-local-secret": secrets.LOCAL_SESSION_SECRET },
	});
	if (!response.ok)
		throw new Failure(`The local API gave no session (${response.status}).`);
	const { token } = (await response.json()) as { token: string };
	return { SUPERSET_API_URL: origin, SUPERSET_API_KEY: token };
}

function runFlow(copy: Copy, file: string, name: string) {
	return spawnSync(
		"bun",
		[
			"--no-env-file",
			"run",
			"apps/desktop/scripts/cdp-flow.ts",
			file,
			"--out",
			join(EVIDENCE, name),
		],
		{
			cwd: ROOT,
			env: {
				...process.env,
				RENDERER_REMOTE_DEBUG_PORT: String(copy.debugPort),
				DESKTOP_VITE_PORT: String(copy.vitePort),
			},
			stdio: "inherit",
		},
	).status;
}

async function start(isEmpty: boolean) {
	const running = readCopy();
	if (running && isOurs(running)) {
		console.log("A copy already runs.");
		return doctor();
	}
	await stop();
	mkdirSync(HOME, { recursive: true });
	const [apiPort, vitePort, debugPort] = await Promise.all([
		freePort(),
		freePort(),
		freePort(),
	]);
	const log = openSync(LOG_FILE, "w");
	const child = spawn("bun", ["--no-env-file", "run", "dev:anvil"], {
		cwd: ROOT,
		env: env({
			ANVIL_LOCAL_PORT: String(apiPort),
			DESKTOP_VITE_PORT: String(vitePort),
			RENDERER_REMOTE_DEBUG_PORT: String(debugPort),
		}),
		stdio: ["ignore", log, log],
		detached: true,
	});
	child.unref();
	const copy = { pid: child.pid ?? 0, apiPort, vitePort, debugPort };
	writeFileSync(STATE_FILE, JSON.stringify(copy));

	const deadline = Date.now() + START_TIMEOUT_MS;
	while (!Object.values(await check(copy)).every(Boolean)) {
		if (child.exitCode !== null || Date.now() > deadline) {
			console.error(readFileSync(LOG_FILE, "utf8").slice(-4000));
			await stop();
			throw new Failure("Anvil did not start. Its last output is above.");
		}
		await Bun.sleep(500);
	}
	const isDrawn = runFlow(copy, join(FLOWS, "first-screen.json"), "start");
	if (isDrawn !== 0) throw new Failure("The window did not draw.");
	if (!isEmpty) {
		for (const name of SEED_RUNS) {
			const seed = anvil(["run", "starter", "--name", name], "pipe");
			if (seed.status !== 0)
				throw new Failure(`The seed run failed:\n${seed.stderr}`);
		}
	}
	await doctor();
}

async function doctor() {
	const copy = requireCopy();
	const checks = await check(copy);
	for (const [name, ok] of Object.entries(checks))
		console.log(`${ok ? "ok  " : "FAIL"}  ${name}`);
	console.log(
		`window http://localhost:${copy.vitePort}  API :${copy.apiPort}  debug :${copy.debugPort}\ndata ${DATA_DIR}\nlog ${LOG_FILE}`,
	);
	if (!Object.values(checks).every(Boolean))
		throw new Failure("This copy is not healthy. Run stop, then start.");
}

async function flow(names: string[]) {
	const copy = requireCopy();
	const saved = readdirSync(FLOWS)
		.filter((file) => file.endsWith(".json"))
		.map((file) => file.slice(0, -".json".length));
	if (names.length === 0)
		throw new Failure(
			`Name a flow: ${saved.join(", ")}, "all", or a JSON file.`,
		);
	const failed = (names[0] === "all" ? saved : names).filter((name) => {
		console.log(`\n== ${name}`);
		const file = saved.includes(name)
			? join(FLOWS, `${name}.json`)
			: resolve(name);
		const folder = name.replace(/^.*\//, "").replace(/\.json$/, "");
		return runFlow(copy, file, folder) !== 0;
	});
	if (failed.length) throw new Failure(`Failed: ${failed.join(", ")}`);
}

/** Calls the MCP server as an agent does. Without a tool, it lists the tools. */
async function tool(name: string | undefined, input = "{}") {
	requireCopy();
	const server = Bun.spawn(
		[join(DATA_DIR, "desktop", "bin", "anvil"), "run", "mcp"],
		{ cwd: ROOT, env: env(), stdin: "pipe", stderr: "inherit" },
	);
	const send = (message: object) =>
		server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
	send({
		id: 1,
		method: "initialize",
		params: {
			protocolVersion: "2025-06-18",
			capabilities: {},
			clientInfo: { name: "verify-anvil", version: "1" },
		},
	});
	send({ method: "notifications/initialized" });
	send(
		name
			? {
					id: 2,
					method: "tools/call",
					params: { name, arguments: JSON.parse(input) },
				}
			: { id: 2, method: "tools/list" },
	);
	server.stdin.flush();
	const timeout = setTimeout(() => {
		console.error(`No answer in ${TOOL_TIMEOUT_MS / 1000} s.`);
		server.kill("SIGKILL");
	}, TOOL_TIMEOUT_MS);
	let buffer = "";
	const decoder = new TextDecoder();
	for await (const chunk of server.stdout) {
		buffer += decoder.decode(chunk, { stream: true });
		const lines = buffer.split("\n");
		buffer = lines.pop() ?? "";
		const answer = lines
			.map((line) => JSON.parse(line))
			.find(({ id }) => id === 2);
		if (!answer) continue;
		clearTimeout(timeout);
		server.kill("SIGKILL");
		if (answer.error) throw new Failure(answer.error.message);
		const { tools, content, structuredContent, isError } = answer.result;
		if (tools) {
			for (const { name, description } of tools)
				console.log(`${name}: ${description}`);
			return;
		}
		const text = content.map((part: { text?: string }) => part.text).join("\n");
		if (isError) throw new Failure(text);
		console.log(JSON.stringify(structuredContent ?? text, null, 2));
		console.error(`${Buffer.byteLength(text)} bytes`);
		return;
	}
	throw new Failure("The MCP server closed without an answer.");
}

async function stop() {
	const copy = readCopy();
	const deadline = Date.now() + STOP_TIMEOUT_MS;
	// The data goes too, so nothing needs a clean exit. A supervisor can start a
	// process again while the others end, so this repeats until none is left.
	for (;;) {
		if (copy && isOurs(copy)) process.kill(-copy.pid, "SIGKILL");
		const left = processesOfCopy();
		if (left.length === 0) break;
		if (Date.now() > deadline)
			throw new Failure(`These processes did not stop: ${left.join(", ")}`);
		for (const pid of left) {
			try {
				process.kill(pid, "SIGKILL");
			} catch {}
		}
		await Bun.sleep(200);
	}
	rmSync(COPY, { recursive: true, force: true, maxRetries: 5 });
	if (copy) console.log(`Stopped. Evidence stays in ${EVIDENCE}`);
}

const [command, ...args] = process.argv.slice(2);
try {
	if (command === "start") await start(args.includes("--empty"));
	else if (command === "doctor") await doctor();
	else if (command === "flow") await flow(args);
	else if (command === "cli") {
		const session = await cliSession(requireCopy());
		process.exitCode = anvil(args, "inherit", session).status ?? 1;
	} else if (command === "tool") await tool(args[0], args[1]);
	else if (command === "stop") await stop();
	else
		throw new Failure(
			"Use: start [--empty] | doctor | flow <name|file|all> | cli <args> | tool [name] [json] | stop",
		);
} catch (error) {
	if (!(error instanceof Failure)) throw error;
	console.error(error.message);
	process.exitCode = 1;
}
