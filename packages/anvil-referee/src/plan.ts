import { type Direction, LogError, type LoopLog } from "./formats";

/** `final`: does the last kept change beat the baseline. `steps`: does each kept change beat the one before it. */
export type Question = "final" | "steps";

export interface PlannedCommit {
	/** As the log wrote it. */
	commit: string;
	sha: string;
	logged: number;
	description: string;
}

export interface Comparison {
	candidate: PlannedCommit;
	reference: PlannedCommit;
}

export interface AuditPlan {
	metric: string;
	direction: Direction;
	/** True when the log does not say, and the user did not either. */
	directionGuessed: boolean;
	question: Question;
	baseline: PlannedCommit;
	/** Each commit once, in the order the loop made them. */
	commits: PlannedCommit[];
	comparisons: Comparison[];
	/** How many wins are judged together. More need a larger difference. */
	tries: number;
	skipped: { commit: string; description: string }[];
}

const COMMIT_ID = /^[0-9a-f]{4,40}$/i;

/** Text from a log reaches git only if it looks like a commit id. */
export const isCommitId = (text: string) => COMMIT_ID.test(text);

export function planAudit(
	log: LoopLog,
	{
		question,
		direction,
		resolve,
	}: {
		question: Question;
		direction?: Direction;
		/** The full id of a commit, or null when the repository does not have it. */
		resolve: (commit: string) => string | null;
	},
): AuditPlan {
	const kept = log.runs.filter(
		(run) => run.status === "keep" && run.value !== null,
	);
	const [first, ...wins] = kept;
	if (!first)
		throw new LogError(
			"The log has no kept run with a result, so it has no baseline.",
		);
	if (wins.length === 0)
		throw new LogError(
			"Nothing to check: the log keeps no change after the baseline.",
		);
	const find = (run: (typeof kept)[number]): PlannedCommit | null => {
		const sha = isCommitId(run.commit) ? resolve(run.commit) : null;
		return sha
			? {
					commit: run.commit,
					sha,
					logged: run.value as number,
					description: run.description,
				}
			: null;
	};
	const baseline = find(first);
	if (!baseline)
		throw new LogError(
			`The baseline commit ${printable(first.commit)} is not in this repository. Run the audit in the repository of the loop.`,
		);
	const found = wins.map((run) => ({ run, planned: find(run) }));
	const skipped = found
		.filter(({ planned }) => !planned)
		.map(({ run }) => ({
			commit: printable(run.commit),
			description: run.description,
		}));
	const available = found.flatMap(({ planned }) => (planned ? [planned] : []));
	const last = found.at(-1);
	if (question === "final" && !last?.planned)
		throw new LogError(
			`The last kept commit ${printable(last?.run.commit ?? "")} is not in this repository. Use --steps to check the kept commits that are.`,
		);
	if (available.length === 0)
		throw new LogError("None of the kept commits is in this repository.");
	const chain =
		question === "final" ? [available.at(-1) as PlannedCommit] : available;
	const comparisons = chain.map((candidate, index) => ({
		candidate,
		reference: question === "final" ? baseline : (chain[index - 1] ?? baseline),
	}));
	return {
		metric: log.metric,
		direction: direction ?? log.direction ?? "min",
		directionGuessed: !direction && !log.direction,
		question,
		baseline,
		commits: [baseline, ...chain],
		comparisons,
		tries: comparisons.length,
		skipped: question === "final" ? [] : skipped,
	};
}

/** Text from a log, safe to print: no control characters, not too long. */
export function printable(text: string, length = 80) {
	// biome-ignore lint/suspicious/noControlCharactersInRegex: removing them is the point
	const clean = text.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").trim();
	return clean.length > length ? `${clean.slice(0, length - 1)}…` : clean;
}
