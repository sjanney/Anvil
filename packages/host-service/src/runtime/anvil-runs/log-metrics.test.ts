import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readRunMetrics, readRunProgress } from "./artifacts";
import { LogMetrics } from "./log-metrics";

async function samplesOf(...chunks: string[]) {
	const root = mkdtempSync(join(tmpdir(), "anvil-log-"));
	try {
		const log = new LogMetrics(root);
		for (const chunk of chunks) log.read(chunk);
		log.end();
		return (await readRunProgress(root)).samples;
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
}

test("reads Trainer logs at the step of the training bar", async () => {
	expect(
		await samplesOf(
			"Map: 100%|████| 900/900 [00:00<00:00]\n",
			" 10%|█         | 50/500 [00:01<00:09]\r{'loss': '2.5', 'learning_rate': '5e-05', 'epo",
			"ch': '0.1'}\n",
			"100%|██████████| 6/6 [00:00<00:00]\r{'eval_loss': 2.25, 'eval_runtime': 0.5, 'epoch': 0.1}\n",
			"{'train_runtime': 9.1, 'train_loss': 2.4, 'epoch': 1.0}\n",
		),
	).toEqual([
		{ step: 50, values: { loss: 2.5, learning_rate: 5e-5, eval_loss: 2.25 } },
	]);
});

test("reads the lines of a plain loop, and keeps later epochs after earlier ones", async () => {
	expect(
		await samplesOf(
			"epoch 1 step 10: train loss 2.0, val loss 2.5\n",
			"epoch 1 step 20: train loss 1.5\n",
			"epoch 2 step 10: train loss 1.0\n",
			"saved step 20 of the run\n",
		),
	).toEqual([
		{ step: 10, values: { train_loss: 2, val_loss: 2.5 } },
		{ step: 20, values: { train_loss: 1.5 } },
		{ step: 30, values: { train_loss: 1 } },
	]);
});

test("keeps the last printed value of each name, and metrics.json still wins", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-log-"));
	try {
		const log = new LogMetrics(root);
		log.read("step 10 loss: 2.0\nMETRIC p95_ms=41.5\nbuild_seconds: 12\n");
		log.read("METRIC p95_ms=39\n");
		log.end();
		expect(await readRunMetrics(root)).toEqual({
			loss: 2,
			p95_ms: 39,
			build_seconds: 12,
		});
		writeFileSync(join(root, "metrics.json"), '{"accuracy":0.9}');
		expect(await readRunMetrics(root)).toEqual({ accuracy: 0.9 });
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("reads JSON lines, and leaves out what is not a number", async () => {
	expect(
		await samplesOf(
			'{"step": 10, "train/loss": 2.5, "lr": 0.001, "model": "tiny"}\n',
			'INFO {"global_step": 20, "loss": 2.0, "done": false, "extra": {"a": 1}}\n',
			'{"event": "saved", "step": 5}\n',
			'{"loss": 9.0, "text": "no step here"}\n',
		),
	).toEqual([
		{ step: 10, values: { "train/loss": 2.5, lr: 0.001 } },
		{ step: 20, values: { loss: 2 } },
	]);
});

test("reads the numbers beside a progress bar", async () => {
	expect(
		await samplesOf(
			"Epoch 1:  50%|█████     | 1/2 [00:01<00:01, 1.0it/s, loss=2.5]\r",
			"Epoch 1:  50%|█████     | 1/2 [00:01<00:01, 1.0it/s, loss=2.5]\r",
			"Epoch 1: 100%|██████████| 2/2 [00:02<00:00, 1.0it/s, loss=2]\n",
			"Validating: 100%|██████████| 1/1 [00:00<00:00, loss=9]\n",
			"Epoch 2:  50%|█████     | 1/2 [00:01<00:01, 1.0it/s, loss=1.5]\n",
		),
	).toEqual([
		{ step: 1, values: { loss: 2.5 } },
		{ step: 2, values: { loss: 2 } },
		{ step: 3, values: { loss: 1.5 } },
	]);
});

test("a long progress bar adds a limited number of points", async () => {
	const total = 100_000;
	const bars = Array.from(
		{ length: 5000 },
		(_, at) =>
			`${Math.floor((at * 100) / 5000)}%|█| ${(at + 1) * 20}/${total} [00:01<00:01, loss=1.5]\r`,
	);
	const samples = await samplesOf(...bars, "\n");
	expect(samples.length).toBeLessThanOrEqual(201);
	expect(samples.at(-1)?.step).toBe(total);
});

test("reads a line that is printed after a progress bar", async () => {
	expect(
		await samplesOf(
			" 50%|█████     | 5/10 [00:01<00:01, 1.0it/s]step 5: loss 2.0\n",
		),
	).toEqual([{ step: 5, values: { loss: 2 } }]);
});

test("a line about an epoch does not move the steps", async () => {
	expect(
		await samplesOf(
			"step 100: train loss 2.0\n",
			"epoch 1 done, val loss 2.5\n",
			"step 200: train loss 1.0\n",
		),
	).toEqual([
		{ step: 100, values: { train_loss: 2, val_loss: 2.5 } },
		{ step: 200, values: { train_loss: 1 } },
	]);
	expect(await samplesOf("epoch 1: loss 2.0\n", "epoch 2: loss 1.0\n")).toEqual(
		[
			{ step: 1, values: { loss: 2 } },
			{ step: 2, values: { loss: 1 } },
		],
	);
});

test("keeps train/loss and val/loss apart", async () => {
	expect(await samplesOf("step 1: train/loss 2.0 val/loss 2.5\n")).toEqual([
		{ step: 1, values: { "train/loss": 2, "val/loss": 2.5 } },
	]);
});
