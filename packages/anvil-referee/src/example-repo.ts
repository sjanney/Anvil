import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * A training script with known results. Each repeat adds the same small noise,
 * so a real gain is easy to see, and a change that does nothing gives none.
 */
const TRAIN = `
const { existsSync, readFileSync } = require("node:fs");
const seed = Number(process.env.ANVIL_SEED || "1");
const config = JSON.parse(readFileSync("config.json", "utf8"));
if (config.needsData && !existsSync("data/train.txt")) { console.error("no data/train.txt"); process.exit(2); }
if (config.crashOnSeed === seed) { console.error("out of memory"); process.exit(1); }
const noise = config.ignoreSeed ? 0 : [0.012, -0.008, 0.004, -0.011, 0.009, -0.003][(seed - 1) % 6];
console.log("step 1 loss: 3.2");
console.log("---");
console.log("val_bpb:          " + (config.quality + noise).toFixed(6));
`;

export interface ExampleRepo {
	root: string;
	commit: (message: string, files: Record<string, string>) => string;
	git: (...args: string[]) => string;
	writeLog: (name: string, text: string) => string;
	cleanup: () => void;
}

export function exampleRepo(): ExampleRepo {
	const root = mkdtempSync(join(tmpdir(), "anvil-referee-test-"));
	const git = (...args: string[]) => {
		const result = Bun.spawnSync(
			[
				"git",
				"-c",
				"user.name=Test",
				"-c",
				"user.email=test@example.com",
				...args,
			],
			{ cwd: root },
		);
		if (result.exitCode !== 0) throw new Error(result.stderr.toString());
		return result.stdout.toString().trim();
	};
	git("init", "--quiet", "--initial-branch=main");
	writeFileSync(join(root, "train.js"), TRAIN);
	const commit = (message: string, files: Record<string, string>) => {
		for (const [path, content] of Object.entries(files))
			writeFileSync(join(root, path), content);
		git("add", "-A");
		git("commit", "--quiet", "-m", message);
		return git("rev-parse", "--short=7", "HEAD");
	};
	return {
		root,
		commit,
		git,
		writeLog: (name, text) => {
			const file = join(root, name);
			writeFileSync(file, text);
			return file;
		},
		cleanup: () => rmSync(root, { recursive: true, force: true }),
	};
}

export const config = (values: Record<string, unknown>) =>
	`${JSON.stringify({ quality: 1, ...values })}\n`;

export const results = (rows: string[][]) =>
	[["commit", "val_bpb", "memory_gb", "status", "description"], ...rows]
		.map((row) => row.join("\t"))
		.join("\n");

/** Runs the example script with the bun that runs the tests. */
export const TRAIN_COMMAND = `"${process.execPath}" train.js`;
