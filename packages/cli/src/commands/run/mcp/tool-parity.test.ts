import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createTrainingServer } from "./training-server";

const COMMANDS = join(import.meta.dir, "../..");

/** Commands whose tool has another name. */
const RENAMED: Record<string, string> = {
	"run ask": "model_ask",
	"run check-data": "dataset_check",
	"run compare": "runs_compare",
	"run places": "places_list",
	"run setup": "training_setup",
	"run test-set list": "test_sets_list",
	"team add": "team_add_tasks",
	"team blocked": "task_blocked",
	"team continue": "task_continue",
	"team done": "task_done",
	"team stop-task": "task_stop",
};

/** Commands that agents do not get as a tool, and why. */
const NO_TOOL: Record<string, string> = {
	"run experiment stop": "an agent closes it with experiment_finish",
	"run export": "a person decides what to share",
	"run limits": "a person sets them, and compute_status reads them",
	"run mcp": "it starts this server",
	"run open": "it can start the code of another person",
	"run starter": "an example for a person",
	"run test-set remove": "a person decides what to delete",
	"run wait": "Anvil sends the agent a message instead",
};

/** Tools that have no command of their own. */
const NO_COMMAND = [
	"answers_compare",
	"checkpoints_list",
	"compute_status",
	"dataset_preview",
	"datasets_search",
	"models_search",
	"projects_list",
	"run_answers",
	"run_code_diff",
];

/** `run fine-tune` is `run_fine_tune`, and `run experiment start` is `experiment_start`. */
const toolName = (command: string) =>
	RENAMED[command] ??
	command.replace(/^run (?=.* )/, "").replaceAll(/[ -]/g, "_");

test("each run and team command has its tool, and each tool has its command", async () => {
	const commands = ["run", "team"].flatMap((group) =>
		readdirSync(join(COMMANDS, group), { recursive: true, encoding: "utf8" })
			.filter((path) => basename(path) === "command.ts")
			.map((path) => `${group} ${dirname(path).replaceAll(/[\\/]/g, " ")}`),
	);
	const [serverTransport, clientTransport] =
		InMemoryTransport.createLinkedPair();
	const client = new Client({ name: "test", version: "0" });
	await createTrainingServer(() => {
		throw new Error("No tool runs here");
	}).connect(serverTransport);
	await client.connect(clientTransport);
	const { tools } = await client.listTools();
	await client.close();

	expect(tools.map(({ name }) => name).sort()).toEqual(
		[
			...commands.filter((command) => !(command in NO_TOOL)).map(toolName),
			...NO_COMMAND,
		].sort(),
	);
	expect(commands).toEqual(
		expect.arrayContaining([...Object.keys(NO_TOOL), ...Object.keys(RENAMED)]),
	);
});
