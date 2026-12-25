import { homedir, userInfo } from "node:os";
import type { AuditedCommit, AuditResult } from "./audit";
import { printable } from "./plan";
import { type JudgedComparison, verdictText } from "./verdict";

/** Takes this computer's folders, the user's name and values set in the command out of a text. */
export function shareable(text: string, folders: readonly string[] = []) {
	let result = text.replace(
		/\b([A-Za-z_][A-Za-z0-9_]*)=("[^"]*"|'[^']*'|\S+)/g,
		(match, name: string) => (/^--?/.test(match) ? match : `${name}=[removed]`),
	);
	for (const folder of [...folders, homedir()].filter(
		(path) => path.length > 1,
	))
		result = result.replaceAll(folder, "~");
	const name = safeUserName();
	if (name && name.length >= 3)
		result = result.replace(
			new RegExp(`\\b${escapeRegExp(name)}\\b`, "g"),
			"[user]",
		);
	return result;
}

function safeUserName() {
	try {
		return userInfo().username;
	} catch {
		return "";
	}
}

const escapeRegExp = (text: string) =>
	text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const short = (sha: string) => sha.slice(0, 7);

const number = (value: number) =>
	Number.isInteger(value)
		? String(value)
		: value.toPrecision(4).replace(/\.?0+$/, "");

const signed = (value: number) => `${value > 0 ? "+" : ""}${number(value)}`;

function freshText(commit: AuditedCommit) {
	if (commit.fresh.length === 0) return "no good runs";
	const mean =
		commit.fresh.reduce((sum, value) => sum + value, 0) / commit.fresh.length;
	return `${number(mean)} (${commit.fresh.length} ${commit.fresh.length === 1 ? "run" : "runs"}${commit.failed ? `, ${commit.failed} failed` : ""})`;
}

function gainText(judged: JudgedComparison) {
	const fresh = judged.freshGain
		? `${signed(judged.freshGain.value)} (likely ${signed(judged.freshGain.low)} to ${signed(judged.freshGain.high)})`
		: "unknown";
	return { logged: signed(judged.loggedGain), fresh };
}

function rows(result: AuditResult) {
	const byId = new Map(result.commits.map((commit) => [commit.sha, commit]));
	return result.comparisons.map((judged) => {
		const candidate = byId.get(judged.candidate) as AuditedCommit;
		const reference = byId.get(judged.reference) as AuditedCommit;
		return { judged, candidate, reference, ...gainText(judged) };
	});
}

function headline(result: AuditResult) {
	const final = result.comparisons.at(-1);
	if (!final) return "No verdict yet: no runs finished.";
	if (result.question === "final")
		return `The final result against the baseline: ${verdictText(final)}.`;
	const held = result.comparisons.filter(
		({ verdict }) => verdict === "holds-up",
	).length;
	return `${held} of ${result.comparisons.length} kept steps hold up.`;
}

const QUESTION = {
	final: "Does the last kept change beat the baseline?",
	steps: "Does each kept change beat the one before it?",
} as const;

export function terminalSummary(result: AuditResult) {
	const lines = [
		"",
		QUESTION[result.question],
		...result.commits.map(
			(commit) =>
				`  ${short(commit.sha)}  logged ${number(commit.logged)}  fresh ${freshText(commit)}  ${printable(commit.description, 50)}`,
		),
		"",
		...rows(result).map(
			({ judged, candidate, reference, logged, fresh }) =>
				`  ${short(candidate.sha)} vs ${short(reference.sha)}: ${verdictText(judged)}. Gain logged ${logged}, fresh ${fresh}.`,
		),
		"",
		headline(result),
		...result.notes,
	];
	return lines.join("\n");
}

function tableCell(text: string) {
	return text.replaceAll("|", "\\|").replaceAll("\n", " ");
}

export function markdownReport(
	result: AuditResult,
	folders: readonly string[] = [],
) {
	const safe = (text: string) =>
		tableCell(shareable(printable(text, 200), folders));
	const lines = [
		"# Audit of an agent loop",
		"",
		`**${headline(result)}**`,
		"",
		`- Question: ${QUESTION[result.question]}`,
		`- Log format: ${result.format}`,
		`- Metric: \`${safe(result.metric)}\`, ${result.direction === "min" ? "lower" : "higher"} is better`,
		`- Command: \`${safe(result.command)}\``,
		`- Fresh runs: ${result.runsDone} of ${result.runsPlanned}, ${result.repeats} of each commit, interleaved, with ANVIL_SEED set to the number of the repeat`,
		"",
		"Only fresh runs decide. The logged score of a kept change was chosen because it was high, so it is shown only beside the fresh one.",
		"",
		"## Commits",
		"",
		"| Commit | Logged | Fresh mean | Fresh runs | Description |",
		"| --- | --- | --- | --- | --- |",
		...result.commits.map((commit) => {
			const mean = commit.fresh.length
				? number(
						commit.fresh.reduce((sum, value) => sum + value, 0) /
							commit.fresh.length,
					)
				: "–";
			return `| \`${short(commit.sha)}\` | ${number(commit.logged)} | ${mean} | ${commit.fresh.map(number).join(", ") || "–"}${commit.failed ? ` (${commit.failed} failed)` : ""} | ${safe(commit.description)} |`;
		}),
		"",
		"## Verdicts",
		"",
		"| Change | Against | Logged gain | Fresh gain | Verdict |",
		"| --- | --- | --- | --- | --- |",
		...rows(result).map(
			({ judged, candidate, reference, logged, fresh }) =>
				`| \`${short(candidate.sha)}\` | \`${short(reference.sha)}\` | ${logged} | ${fresh} | ${verdictText(judged)} |`,
		),
		"",
		`A gain is positive when it is better. The verdict uses Welch's t-test at 5%, divided by the ${result.comparisons.length === 1 ? "one change" : `${result.comparisons.length} changes`} judged.`,
		...(result.notes.length
			? ["", "## Notes", "", ...result.notes.map((note) => `- ${safe(note)}`)]
			: []),
		"",
	];
	return lines.join("\n");
}

function escapeHtml(text: string) {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
}

/** One file with no outside links, so it opens anywhere. */
export function htmlReport(
	result: AuditResult,
	folders: readonly string[] = [],
) {
	const markdown = markdownReport(result, folders);
	const body = markdown
		.split("\n\n")
		.map((block) => {
			const html = escapeHtml(block)
				.replace(/`([^`]+)`/g, "<code>$1</code>")
				.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
			if (html.startsWith("# ")) return `<h1>${html.slice(2)}</h1>`;
			if (html.startsWith("## ")) return `<h2>${html.slice(3)}</h2>`;
			if (html.startsWith("- "))
				return `<ul>${html
					.split("\n")
					.map((line) => `<li>${line.slice(2)}</li>`)
					.join("")}</ul>`;
			if (html.startsWith("| ")) {
				const [head = "", , ...body] = html.split("\n");
				const cells = (line: string, tag: string) =>
					line
						.slice(2, -2)
						.split(/ (?<!\\)\| /)
						.map((cell) => `<${tag}>${cell.replaceAll("\\|", "|")}</${tag}>`)
						.join("");
				return `<table><tr>${cells(head, "th")}</tr>${body.map((line) => `<tr>${cells(line, "td")}</tr>`).join("")}</table>`;
			}
			return html.trim() ? `<p>${html}</p>` : "";
		})
		.join("\n");
	return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Audit of an agent loop</title>
<style>body{font:14px/1.5 system-ui,sans-serif;max-width:960px;margin:2rem auto;padding:0 1rem;color:#1a1a1a}table{border-collapse:collapse;width:100%;margin:1rem 0}th,td{border:1px solid #ddd;padding:4px 8px;text-align:left;vertical-align:top}th{background:#f4f4f4}code{font-family:ui-monospace,monospace;font-size:13px}</style>
</head><body>
${body}
</body></html>
`;
}
