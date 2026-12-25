import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readAnswers, readRunMetrics, readRunProgress } from "./artifacts";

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
		await writeFile(
			join(out, "log-metrics.jsonl"),
			'{"step":2,"val_loss":0.6}\n',
		);
		expect(await readRunMetrics(out)).toEqual({
			loss: 0.4,
			validation_loss: 0.6,
		});
		const result = await readRunProgress(out);
		expect(result.samples).toEqual([
			{ step: 1, values: { loss: 1 } },
			{ step: 2, values: { loss: 0.4, validation_loss: 0.6 } },
		]);
		expect(result.checkpoints).toEqual([
			{
				name: "step-2.json",
				sizeBytes: 2,
				updatedAt: expect.any(Number),
				format: null,
				baseModel: null,
				step: 2,
				validationLoss: 0.6,
				best: true,
			},
		]);
	} finally {
		await rm(out, { recursive: true, force: true });
	}
});

test("text beside the numbers does not hide the numbers", async () => {
	const out = await mkdtemp(join(tmpdir(), "anvil-metrics-"));
	try {
		await writeFile(
			join(out, "metrics.json"),
			'{"accuracy":0.91,"model":"smol","tags":["a"]}',
		);
		await writeFile(
			join(out, "metrics.jsonl"),
			'{"step":1,"loss":2,"phase":"warmup"}\n',
		);
		expect(await readRunMetrics(out)).toEqual({ accuracy: 0.91 });
		expect((await readRunProgress(out)).samples).toEqual([
			{ step: 1, values: { loss: 2 } },
		]);
	} finally {
		await rm(out, { recursive: true, force: true });
	}
});

test("reads the answers of an evaluation and skips a half-written line", async () => {
	const out = await mkdtemp(join(tmpdir(), "anvil-answers-"));
	try {
		const answer = { prompt: "2+2", expected: "4", answer: "4", correct: true };
		await writeFile(
			join(out, "answers.jsonl"),
			`${JSON.stringify(answer)}\n{"prompt":"3`,
		);
		expect(await readAnswers(out)).toEqual([answer]);
	} finally {
		await rm(out, { recursive: true, force: true });
	}
});
