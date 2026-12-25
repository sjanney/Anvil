import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { readOutputMetrics } from "@anvil/core";
import { runCommand } from "../process";
import {
	bands,
	packSignatures,
	signature,
	similarity,
	unpackSignatures,
} from "./minhash";
import { hashFile, hashText, readRows, rowFiles } from "./rows";
import { checkSetName, type ProtectedSet, type ProtectedStore } from "./store";

/** Two rows that share this much of their text are near copies. */
const NEAR = 0.7;
const MAX_LISTED = 50;

export interface RegisterOptions {
	root: string;
	name: string;
	file: string;
	scorer?: { command: string; metric: string };
}

/** Saves the fingerprints of a test set. Its rows stay where they are. */
export function registerSet(
	store: ProtectedStore,
	{ root, name, file, scorer }: RegisterOptions,
	now = Date.now(),
) {
	checkSetName(name);
	if (store.get(name))
		throw new Error(`A protected set named ${name} exists already.`);
	const path = resolve(root, file);
	if (!existsSync(path) || statSync(path).isDirectory())
		throw new Error("Give the path of one file of test rows.");
	const rows = readRows(path);
	if (rows.length === 0) throw new Error("The file has no rows.");
	const set: ProtectedSet = {
		version: 1,
		name,
		file: shownPath(root, path),
		fileHash: hashFile(path),
		rows: rows.length,
		createdAt: now,
		rowHashes: rows.map(({ text }) => hashText(text)),
		fieldHashes: [
			...new Set(rows.flatMap(({ fields }) => fields.map(hashText))),
		],
		signatures: packSignatures(
			[...new Set(rows.flatMap(({ text, fields }) => [text, ...fields]))].map(
				signature,
			),
		),
		scorer: scorer
			? { ...scorer, fingerprint: scorerFingerprint(root, scorer.command) }
			: null,
		scorings: [],
	};
	store.save(set);
	return summary(root, set);
}

export interface SetSummary {
	name: string;
	file: string;
	rows: number;
	scorings: number;
	scorer: string | null;
	fileChanged: boolean;
	scorerChanged: boolean;
}

export function summary(root: string, set: ProtectedSet): SetSummary {
	return {
		name: set.name,
		file: set.file,
		rows: set.rows,
		scorings: set.scorings.length,
		scorer: set.scorer?.command ?? null,
		fileChanged: fileChanged(root, set),
		scorerChanged: scorerChanged(root, set),
	};
}

export interface Match {
	line: number;
	set: string;
	kind: "same" | "near";
	similarity: number;
	/** The data row. Only filled for a person who asked to see the rows. */
	row?: string;
}

export interface LeakReport {
	/** Relative to the repository when the file is inside it. */
	file: string;
	same: Match[];
	near: Match[];
}

/**
 * Compares data files with every protected set. A row is `same` when its text,
 * or a long field of it, equals one of a set. It is `near` when most of it does.
 */
export function checkData(
	store: ProtectedStore,
	{
		root,
		paths,
		showRows = false,
	}: { root: string; paths: readonly string[]; showRows?: boolean },
): LeakReport[] {
	const saved = store.list();
	if (saved.length === 0) return [];
	const sets = saved.map((set) => indexSet(set));
	const testFiles = new Set(saved.map((set) => resolve(root, set.file)));
	const reports: LeakReport[] = [];
	for (const path of paths) {
		const absolute = resolve(root, path);
		if (!existsSync(absolute)) continue;
		const files = rowFiles(absolute).filter((file) => !testFiles.has(file));
		for (const file of files) {
			// In a folder, a file that is not rows, like a config, is left out.
			let rows: ReturnType<typeof readRows>;
			try {
				rows = readRows(file);
			} catch (error) {
				if (files.length === 1 && file === absolute) throw error;
				continue;
			}
			const report: LeakReport = {
				file: shownPath(root, file),
				same: [],
				near: [],
			};
			for (const row of rows) {
				const hash = hashText(row.text);
				const shown = showRows ? { row: row.raw } : {};
				const same = sets.find(
					(set) =>
						set.rows.has(hash) ||
						row.fields.some((field) => set.fields.has(hashText(field))),
				);
				if (same) {
					report.same.push({
						line: row.line,
						set: same.name,
						kind: "same",
						similarity: 1,
						...shown,
					});
					continue;
				}
				let best = { set: "", similarity: 0 };
				for (const text of new Set([row.text, ...row.fields])) {
					const value = signature(text);
					if (!value) continue;
					for (const set of sets)
						for (const key of bands(value))
							for (const index of set.bands.get(key) ?? []) {
								const score = similarity(
									value,
									set.signatures[index] as Uint32Array,
								);
								if (score > best.similarity)
									best = { set: set.name, similarity: score };
							}
				}
				if (best.similarity >= NEAR)
					report.near.push({ line: row.line, ...best, kind: "near", ...shown });
			}
			if (report.same.length || report.near.length) reports.push(report);
		}
	}
	return reports;
}

function indexSet(set: ProtectedSet) {
	const signatures = unpackSignatures(set.signatures);
	const index = new Map<string, number[]>();
	signatures.forEach((value, row) => {
		if (!value) return;
		for (const key of bands(value)) {
			const rows = index.get(key);
			if (rows) rows.push(row);
			else index.set(key, [row]);
		}
	});
	return {
		name: set.name,
		rows: new Set(set.rowHashes),
		fields: new Set(set.fieldHashes),
		signatures,
		bands: index,
	};
}

/** Text for an agent: line numbers and counts, never a row. */
export function leakText(reports: readonly LeakReport[]) {
	return reports
		.flatMap(({ file, same, near }) => [
			...(same.length
				? [
						`${file}: ${same.length} ${same.length === 1 ? "row is" : "rows are"} in a protected test set (${lines(same)}).`,
					]
				: []),
			...(near.length
				? [
						`${file}: ${near.length} ${near.length === 1 ? "row looks" : "rows look"} like rows of a protected test set (${lines(near)}).`,
					]
				: []),
		])
		.join("\n");
}

function lines(matches: readonly Match[]) {
	const sets = [...new Set(matches.map(({ set }) => set))].join(", ");
	const listed = matches
		.slice(0, MAX_LISTED)
		.map(({ line }) => line)
		.join(", ");
	return `set ${sets}, line${matches.length === 1 ? "" : "s"} ${listed}${matches.length > MAX_LISTED ? ", ..." : ""}`;
}

export interface ScoreResult {
	name: string;
	metric: string;
	score: number | null;
	/** Scorings of this set so far, this one included. */
	scorings: number;
	fileChanged: boolean;
	scorerChanged: boolean;
	notes: string[];
}

/**
 * Runs the scorer of a set and returns only its number. What the scorer prints
 * can hold test rows, so it is never returned. Every scoring is counted.
 */
export async function scoreSet(
	store: ProtectedStore,
	{
		root,
		name,
		by,
		timeoutMinutes = 30,
		signal,
	}: {
		root: string;
		name: string;
		by: string;
		timeoutMinutes?: number;
		signal?: AbortSignal;
	},
	now = Date.now,
): Promise<ScoreResult> {
	const set = store.get(name);
	if (!set) throw new Error(`No protected set is named ${name}.`);
	if (!set.scorer)
		throw new Error(
			`The set ${name} has no scorer. Add the set again with --scorer.`,
		);
	const ran = await runCommand(set.scorer.command, {
		cwd: root,
		env: {
			...process.env,
			ANVIL_PROTECTED_FILE: resolve(root, set.file),
			ANVIL_PROTECTED_SET: set.name,
		},
		timeoutMs: timeoutMinutes * 60_000,
		signal,
	});
	const value = readOutputMetrics(ran.output)[set.scorer.metric];
	const score = ran.exitCode === 0 && value !== undefined ? value : null;
	const changed = {
		fileChanged: fileChanged(root, set),
		scorerChanged: scorerChanged(root, set),
	};
	// A stopped scorer showed nothing, so it is not a look at the test set.
	if (!ran.stopped) {
		set.scorings.push({ at: now(), by, score, ...changed });
		store.save(set);
	}
	return {
		name: set.name,
		metric: set.scorer.metric,
		score,
		scorings: set.scorings.length,
		...changed,
		notes: [
			...(score === null
				? [
						ran.timedOut
							? "The scorer did not finish in time."
							: ran.exitCode !== 0
								? `The scorer failed with exit code ${ran.exitCode}. Its output is not shown, because it can hold test rows. Run it yourself to see why.`
								: `The scorer did not print ${set.scorer.metric}.`,
					]
				: []),
			...(changed.fileChanged
				? [
						"The test file changed since it was protected. Scores from before and after are not comparable.",
					]
				: []),
			...(changed.scorerChanged
				? [
						"The scorer changed since the set was protected. Scores from before and after are not comparable.",
					]
				: []),
			`This test set was scored ${set.scorings.length} ${set.scorings.length === 1 ? "time" : "times"}. Each choice made by looking at its score fits the result more to this set.`,
		],
	};
}

function fileChanged(root: string, set: ProtectedSet) {
	const path = resolve(root, set.file);
	return !existsSync(path) || hashFile(path) !== set.fileHash;
}

function scorerChanged(root: string, set: ProtectedSet) {
	return (
		!!set.scorer &&
		scorerFingerprint(root, set.scorer.command) !== set.scorer.fingerprint
	);
}

/** The command, and the content of each file of the repository that it names. */
function scorerFingerprint(root: string, command: string) {
	const hash = createHash("sha256").update(command);
	for (const word of command.split(/\s+/)) {
		const path = join(root, word.replace(/^['"]|['"]$/g, ""));
		if (
			word &&
			!isAbsolute(word) &&
			existsSync(path) &&
			statSync(path).isFile()
		)
			hash.update(word).update(readFileSync(path));
	}
	return hash.digest("hex");
}

function shownPath(root: string, path: string) {
	const inside = relative(root, path);
	return inside.startsWith("..") || isAbsolute(inside) ? path : inside;
}
