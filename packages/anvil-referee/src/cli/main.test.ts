import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bundle } from "../../scripts/bundle";
import {
	config,
	type ExampleRepo,
	exampleRepo,
	results,
	TRAIN_COMMAND,
} from "../example-repo";

// The npm package runs on Node, so these tests run its bundle with Node.
let folder: string;
let file: string;
let repo: ExampleRepo;

beforeAll(async () => {
	folder = mkdtempSync(join(tmpdir(), "anvil-referee-cli-"));
	file = join(folder, "anvil-referee.mjs");
	writeFileSync(file, await bundle("src/cli/main.ts"));
	repo = exampleRepo();
	const base = repo.commit("baseline", { "config.json": config({}) });
	const better = repo.commit("better", {
		"config.json": config({ quality: 0.9 }),
	});
	repo.writeLog(
		"results.tsv",
		results([
			[base, "1.0", "0", "keep", "baseline"],
			[better, "0.9", "0", "keep", "better"],
		]),
	);
});

afterAll(() => {
	repo?.cleanup();
	rmSync(folder, { recursive: true, force: true });
});

function start(args: string[], input = "") {
	const { exitCode, stdout, stderr } = Bun.spawnSync(["node", file, ...args], {
		cwd: repo.root,
		// Without the variables of an agent or CI, which turn on --json.
		env: { PATH: process.env.PATH, HOME: process.env.HOME },
		stdin: Buffer.from(input),
	});
	return { exitCode, stdout: stdout.toString(), stderr: stderr.toString() };
}

test("audit reruns the kept results and writes a report", () => {
	const ran = start([
		"audit",
		"results.tsv",
		"--command",
		TRAIN_COMMAND,
		"--yes",
		"--report",
		"audit.md",
	]);
	expect(ran.stderr).toContain("[6/6]");
	expect(ran.stdout).toContain(
		"The final result against the baseline: holds up.",
	);
	expect(ran.exitCode).toBe(0);
	expect(readFileSync(join(repo.root, "audit.md"), "utf8")).toContain(
		"holds up",
	);
});

test("audit runs no code without a terminal to ask or --yes", () => {
	const ran = start([
		"audit",
		"results.tsv",
		"--command",
		"touch ran.txt",
		"--fresh",
	]);
	expect(ran.exitCode).toBe(1);
	expect(ran.stderr).toContain("then pass --yes");
	expect(ran.stderr).not.toContain("[1/6]");
});

test("without arguments it answers an agent over MCP", () => {
	const ran = start(
		[],
		`${JSON.stringify({
			jsonrpc: "2.0",
			id: 1,
			method: "initialize",
			params: {
				protocolVersion: "2025-06-18",
				capabilities: {},
				clientInfo: { name: "test", version: "0" },
			},
		})}\n`,
	);
	expect(JSON.parse(ran.stdout).result.serverInfo.name).toBe("anvil-referee");
});
