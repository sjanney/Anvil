import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { anvilRunsRouter } from "../anvil-runs";

test("the router serves each file here, and no name is used twice", async () => {
	const files = readdirSync(import.meta.dir).filter(
		(file) => !file.endsWith(".test.ts"),
	);
	const names = (
		await Promise.all(files.map((file) => import(join(import.meta.dir, file))))
	).flatMap((module) =>
		Object.values(module).flatMap((group) => Object.keys(group as object)),
	);
	expect(names.sort()).toEqual(Object.keys(anvilRunsRouter._def.record).sort());
});
