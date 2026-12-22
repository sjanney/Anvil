import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRunProgress } from "./artifacts";

test("returns complete, deduplicated samples and real checkpoint metadata", async () => {
	const out = await mkdtemp(join(tmpdir(), "anvil-progress-"));
	try {
		const checkpoints = join(out, "checkpoints");
		await mkdir(checkpoints);
		await writeFile(join(checkpoints, "step-2.json"), "{}");
		await symlink(join(out, "metrics.jsonl"), join(checkpoints, "symlink"));
		await writeFile(
			join(out, "metrics.jsonl"),
			[
				'{"step":2,"loss":0.5}',
				'{"step":1,"loss":1}',
				"invalid",
				'{"step":2,"loss":0.4}',
				'{"step":2,"validation_loss":0.6}',
				'{"step":3,"loss":0.2}',
			].join("\n"),
		);
		const result = await readRunProgress(out);
		expect(result.samples).toEqual([
			{ step: 1, values: { loss: 1 } },
			{ step: 2, values: { loss: 0.4, validation_loss: 0.6 } },
		]);
		expect(result.checkpoints).toEqual([
			{ name: "step-2.json", sizeBytes: 2, updatedAt: expect.any(Number) },
		]);
	} finally {
		await rm(out, { recursive: true, force: true });
	}
});
