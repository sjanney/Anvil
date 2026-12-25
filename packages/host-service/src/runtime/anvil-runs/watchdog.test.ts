import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LogMetrics } from "./log-metrics";
import { findDivergence, findStopReason, readTrainingLosses } from "./watchdog";

const MINUTE = 60_000;
const healthy = {
	activeMs: MINUTE,
	maxMs: 360 * MINUTE,
	budgetMs: Number.POSITIVE_INFINITY,
	idleMs: 0,
	stallMs: 30 * MINUTE,
	divergence: null,
	freeDiskBytes: 100,
	minFreeDiskBytes: 10,
};

test("each limit has its own stop reason", () => {
	expect(findStopReason(healthy)).toBeNull();
	for (const [change, reason] of [
		[{ activeMs: 360 * MINUTE }, "time_limit"],
		[{ budgetMs: MINUTE }, "budget"],
		[{ idleMs: 30 * MINUTE }, "stalled"],
		[{ freeDiskBytes: 4 }, "disk_low"],
		[{ divergence: "bad loss" }, "diverged"],
	] as const)
		expect(findStopReason({ ...healthy, ...change })?.reason).toBe(reason);
	expect(findStopReason({ ...healthy, freeDiskBytes: 6 })).toBeNull();
});

test("only a sustained loss explosion is a divergence", () => {
	expect(findDivergence([2, 9, 9, 2, 9, 9], 2)).toBeNull();
	expect(findDivergence([2, 1, 9, 9, 9, 9, 9], 2)).toContain("first value");
	expect(findDivergence([1, Number.NaN, 1, Number.NaN], 1)).toBeNull();
	expect(findDivergence([-5, -4, -4, -4, -4, -4], -5)).toBeNull();
});

test("notices a loss that is not a number, by each name that scripts use", async () => {
	const root = mkdtempSync(join(tmpdir(), "anvil-watchdog-"));
	try {
		for (const name of ["loss", "train_loss", "train/loss", "training/loss"]) {
			writeFileSync(
				join(root, "metrics.jsonl"),
				`{"step": 1, "${name}": NaN, "val/loss": 2}\n`.repeat(3),
			);
			const losses = await readTrainingLosses(root);
			expect(findDivergence(losses, 1)).toContain("not a finite number");
		}
		rmSync(join(root, "metrics.jsonl"));

		const log = new LogMetrics(root);
		for (const step of [1, 2, 3])
			log.read(`{"step": ${step}, "train/loss": NaN}\n`);
		log.end();
		const losses = await readTrainingLosses(root);
		expect(findDivergence(losses, 1)).toContain("not a finite number");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
