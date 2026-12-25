import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

export interface FreshRun {
	sha: string;
	repeat: number;
	seed: number;
	value: number | null;
	seconds: number;
	/** Why the run gave no value. */
	failure: "exit" | "timeout" | "no-metric" | null;
	exitCode: number | null;
}

export interface AuditState {
	version: 1;
	runs: FreshRun[];
	/** Temporary copies that are still on disk. A stopped audit removes them on the next start. */
	worktrees: string[];
}

/** The progress of an audit, kept in git's own folder so that it can resume. */
export class AuditStore {
	readonly file: string;

	constructor(gitDirectory: string, identity: unknown) {
		const key = createHash("sha256")
			.update(JSON.stringify(identity))
			.digest("hex")
			.slice(0, 16);
		this.file = join(gitDirectory, "anvil-audit", `${key}.json`);
	}

	read(): AuditState {
		try {
			const state = JSON.parse(readFileSync(this.file, "utf8")) as AuditState;
			if (state.version === 1 && Array.isArray(state.runs)) return state;
		} catch {
			// No progress yet, or a damaged file: start again.
		}
		return { version: 1, runs: [], worktrees: [] };
	}

	write(state: AuditState) {
		mkdirSync(join(this.file, ".."), { recursive: true });
		const partial = `${this.file}.partial`;
		writeFileSync(partial, JSON.stringify(state, null, "\t"));
		renameSync(partial, this.file);
	}

	clear() {
		if (existsSync(this.file)) rmSync(this.file);
	}
}
