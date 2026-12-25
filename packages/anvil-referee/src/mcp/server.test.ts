import { afterEach, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { sourceHash } from "../../scripts/source-hash";
import {
	config,
	type ExampleRepo,
	exampleRepo,
	results,
	TRAIN_COMMAND,
} from "../example-repo";
import { createServer } from "./server";

const repos: ExampleRepo[] = [];
afterEach(() => {
	for (const repo of repos.splice(0)) repo.cleanup();
});

async function connect() {
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createServer().connect(serverTransport);
	await client.connect(clientTransport);
	return async (name: string, args: Record<string, unknown>) => {
		const result = await client.callTool({ name, arguments: args });
		const [first] = result.content as { text: string }[];
		return { text: first?.text ?? "", isError: !!result.isError, result };
	};
}

// A change to this package or to @anvil/core, also one from main, needs
// `bun run --cwd packages/anvil-referee build:plugin`.
test("the plugin's server was built from the current code", () => {
	const server = readFileSync(
		join(import.meta.dir, "../../plugin/server/anvil-referee-mcp.js"),
		"utf8",
	);
	expect(server.split("\n")[1]).toContain(`source: ${sourceHash()}`);
});

test("compare says whether one list of results beats another", async () => {
	const call = await connect();
	const clear = await call("compare", {
		candidate: [0.91, 0.92, 0.915],
		reference: [0.85, 0.86, 0.855],
		direction: "max",
	});
	expect(clear.text).toStartWith("The candidate: holds up.");
	const noisy = await call("compare", {
		candidate: [0.91, 0.8, 0.95],
		reference: [0.85, 0.86, 0.855],
		direction: "max",
	});
	expect(noisy.text).toStartWith("The candidate: not proven");
});

test("audit_plan runs nothing, and audit_run judges with fresh runs", async () => {
	const repo = exampleRepo();
	repos.push(repo);
	const base = repo.commit("baseline", {
		"config.json": config({ quality: 1 }),
	});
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
	const call = await connect();
	const input = { log: "results.tsv", cwd: repo.root, command: TRAIN_COMMAND };
	const plan = await call("audit_plan", input);
	expect(plan.text).toContain("Runs: 3 of each commit, interleaved, 6 in all.");
	expect(plan.text).not.toContain("[1/6]");
	const run = await call("audit_run", input);
	expect(run.text).toContain(
		"The final result against the baseline: holds up.",
	);
});

test("the protected-set tools give line numbers and scores, never rows", async () => {
	const repo = exampleRepo();
	repos.push(repo);
	const row =
		"A train leaves at nine and travels sixty miles. When does it arrive?";
	repo.commit("start", {
		"score.js": `console.log(require("fs").readFileSync(process.env.ANVIL_PROTECTED_FILE, "utf8")); console.log("accuracy: 0.5")`,
	});
	writeFileSync(join(repo.root, "test.txt"), `${row}\n`);
	writeFileSync(
		join(repo.root, "train.txt"),
		`Hello there, a training line.\n${row}\n`,
	);
	const call = await connect();
	const added = await call("protected_add", {
		cwd: repo.root,
		name: "exam",
		file: "test.txt",
		scorer: `"${process.execPath}" score.js`,
		metric: "accuracy",
	});
	expect(added.text).toBe("Protected 1 row of test.txt as exam.");
	const checked = await call("protected_check", {
		cwd: repo.root,
		paths: ["train.txt"],
	});
	expect(checked.text).toStartWith(
		"train.txt: 1 row is in a protected test set (set exam, line 2).",
	);
	const scored = await call("protected_score", {
		cwd: repo.root,
		name: "exam",
	});
	expect(scored.text).toStartWith(
		"accuracy: 0.5\nThis test set was scored 1 time.",
	);
	for (const answer of [added, checked, scored])
		expect(JSON.stringify(answer.result)).not.toContain("train leaves");
});
