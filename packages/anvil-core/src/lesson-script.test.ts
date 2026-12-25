import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const script = resolve(
	import.meta.dir,
	"../../../plugins/paradev/skills/anvil-teach-training/scripts/lesson.py",
);
const python = Bun.which("python3");
const roots: string[] = [];
afterEach(() => {
	for (const root of roots.splice(0))
		rmSync(root, { recursive: true, force: true });
});

function train(args: string[], env: Record<string, string> = {}) {
	const dir = mkdtempSync(join(tmpdir(), "anvil-lesson-"));
	roots.push(dir);
	const { exitCode, stderr } = Bun.spawnSync(
		[python ?? "python3", script, ...args],
		{ env: { ...process.env, ANVIL_SEED: "1", ...env, ANVIL_RUN_DIR: dir } },
	);
	expect(stderr.toString()).toBe("");
	expect(exitCode).toBe(0);
	const metrics = JSON.parse(readFileSync(join(dir, "metrics.json"), "utf8"));
	return { dir, metrics };
}

test.skipIf(!python)("the overfitting lesson shows overfitting", () => {
	const { metrics } = train(
		"--examples 40 --mistakes 0.2 --width 64 --steps 1500".split(" "),
	);
	expect(metrics.loss).toBeLessThan(metrics.best_validation_loss);
	expect(metrics.validation_loss).toBeGreaterThan(
		metrics.best_validation_loss * 1.5,
	);
	expect(metrics.best_step).toBeLessThan(1500);
});

test.skipIf(!python)(
	"a resumed lesson ends like one that never stopped",
	() => {
		const half = train(["--steps", "100"]);
		const resumed = train(["--steps", "200"], {
			ANVIL_RESUME_FROM: join(half.dir, "checkpoints", "step-100.json"),
		});
		const { metrics } = train(["--steps", "200"]);
		expect(resumed.metrics.validation_loss).toBe(metrics.validation_loss);
	},
);
