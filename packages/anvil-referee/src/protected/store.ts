import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

export interface Scoring {
	at: number;
	/** Who asked: "agent" or "terminal". */
	by: string;
	score: number | null;
	fileChanged: boolean;
	scorerChanged: boolean;
}

/** A protected test set. It holds fingerprints of the rows, never the rows. */
export interface ProtectedSet {
	version: 1;
	name: string;
	/** Relative to the repository when the file is inside it. */
	file: string;
	fileHash: string;
	rows: number;
	createdAt: number;
	rowHashes: string[];
	fieldHashes: string[];
	/** MinHash signatures of the rows and of their long fields, packed. */
	signatures: string;
	scorer: { command: string; metric: string; fingerprint: string } | null;
	scorings: Scoring[];
}

const NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function checkSetName(name: string) {
	if (!NAME.test(name))
		throw new Error(
			"A name has lower-case letters, digits, dots, dashes and underscores, up to 64.",
		);
	return name;
}

/** Protected sets of one repository, kept in git's own folder and not in the checkout. */
export class ProtectedStore {
	readonly directory: string;

	constructor(gitDirectory: string) {
		this.directory = join(gitDirectory, "anvil-protected");
	}

	list(): ProtectedSet[] {
		if (!existsSync(this.directory)) return [];
		return readdirSync(this.directory)
			.filter((name) => name.endsWith(".json"))
			.sort()
			.flatMap((name) => {
				const set = this.read(name.slice(0, -5));
				return set ? [set] : [];
			});
	}

	get(name: string) {
		return this.read(checkSetName(name));
	}

	save(set: ProtectedSet) {
		mkdirSync(this.directory, { recursive: true });
		const file = join(this.directory, `${checkSetName(set.name)}.json`);
		writeFileSync(`${file}.partial`, JSON.stringify(set));
		renameSync(`${file}.partial`, file);
	}

	private read(name: string): ProtectedSet | null {
		try {
			const set = JSON.parse(
				readFileSync(join(this.directory, `${name}.json`), "utf8"),
			) as ProtectedSet;
			return set.version === 1 ? set : null;
		} catch {
			return null;
		}
	}
}
