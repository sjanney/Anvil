import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Low } from "lowdb";
import { JSONFile } from "lowdb/node";
import { moveDamagedStateAside } from "./move-damaged-state-aside";

const dir = mkdtempSync(join(tmpdir(), "anvil-app-state-"));
const file = join(dir, "app-state.json");
afterEach(() => {
	for (const name of readdirSync(dir)) rmSync(join(dir, name));
});
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));

test.each([
	"",
	'{"tabsState":{"tabs":[',
])("opens with the defaults and keeps the damaged file: %p", async (damaged) => {
	await writeFile(file, damaged);
	await moveDamagedStateAside(file);

	const state = new Low(new JSONFile<{ isDefault: boolean }>(file), {
		isDefault: true,
	});
	await state.read();
	expect(state.data).toEqual({ isDefault: true });
	const [aside] = readdirSync(dir);
	expect(aside).toMatch(/^app-state\.json\.damaged-\d+$/);
	expect(readFileSync(join(dir, aside as string), "utf8")).toBe(damaged);
});

test("leaves a good file and a missing file alone", async () => {
	await moveDamagedStateAside(file);
	expect(readdirSync(dir)).toEqual([]);
	await writeFile(file, "{}");
	await moveDamagedStateAside(file);
	expect(readdirSync(dir)).toEqual(["app-state.json"]);
});
