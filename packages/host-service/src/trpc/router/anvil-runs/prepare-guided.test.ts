import { expect, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { guidedRunSchema } from "@anvil/core";
import type { AnvilRuns } from "../../../runtime/anvil-runs/anvil-runs";
import { prepareGuided } from "./prepare-guided";

test("a fine-tune gets the full path of its dataset and a free GPU", async () => {
	const python = join(mkdtempSync(join(tmpdir(), "anvil-python-")), "python");
	writeFileSync(
		python,
		`#!/bin/sh\necho '${JSON.stringify({ python, missing: [] })}'\n`,
	);
	chmodSync(python, 0o755);
	const runs = {
		pythonPath: () => python,
		compute: async () => ({ python: "Python 3", gpus: [{ id: 0 }] }),
		folders: {
			project: () => "/project",
			findData: (_: unknown, path: string) => `/project/${path}`,
		},
	} as unknown as AnvilRuns;

	const { spec, configuration } = await prepareGuided(runs, {
		projectId: "project",
		run: guidedRunSchema.parse({
			recipe: "lora",
			name: "Run",
			model: "org/model",
			dataset: "rows.jsonl",
		}),
	});
	expect(spec).toMatchObject({
		command: python,
		data: ["/project/rows.jsonl"],
		gpuCount: 1,
	});
	expect(configuration).toEqual({
		recipe: "lora",
		model: "org/model",
		dataset: "/project/rows.jsonl",
	});
});
