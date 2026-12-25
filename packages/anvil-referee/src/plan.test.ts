import { expect, test } from "bun:test";
import type { LoopLog } from "./formats";
import { planAudit } from "./plan";

const run = (
	commit: string,
	value: number | null,
	status: "keep" | "discard" | "crash" = "keep",
) => ({
	commit,
	value,
	status,
	description: commit,
	seconds: null,
});

const log: LoopLog = {
	format: "autoresearch",
	metric: "val_bpb",
	direction: null,
	command: null,
	copies: [],
	runs: [
		run("aaaaaaa", 1),
		run("bbbbbbb", 0.98),
		run("ccccccc", 1.1, "discard"),
		run("--upload-pack=touch x", 0.97),
		run("ddddddd", 0.96),
	],
};

test("the final question compares the last kept commit with the baseline once", () => {
	const plan = planAudit(log, {
		question: "final",
		resolve: (commit) => `${commit}full`,
	});
	expect(plan.commits.map(({ commit }) => commit)).toEqual([
		"aaaaaaa",
		"ddddddd",
	]);
	expect(plan.tries).toBe(1);
	expect(plan.direction).toBe("min");
	expect(plan.directionGuessed).toBe(true);
});

test("steps compare each kept commit with the one before, skip missing ones, and never pass log text to git", () => {
	const asked: string[] = [];
	const plan = planAudit(log, {
		question: "steps",
		direction: "min",
		resolve: (commit) => {
			asked.push(commit);
			return commit === "bbbbbbb" ? null : `${commit}full`;
		},
	});
	expect(asked).not.toContain("--upload-pack=touch x");
	expect(
		plan.comparisons.map(({ candidate, reference }) => [
			candidate.commit,
			reference.commit,
		]),
	).toEqual([["ddddddd", "aaaaaaa"]]);
	expect(plan.skipped.map(({ commit }) => commit)).toEqual([
		"bbbbbbb",
		"--upload-pack=touch x",
	]);
	expect(plan.tries).toBe(1);
});

test("a missing baseline or a log with no kept change is a clear error", () => {
	expect(() =>
		planAudit(log, { question: "final", resolve: () => null }),
	).toThrow("The baseline commit aaaaaaa is not in this repository");
	expect(() =>
		planAudit(
			{ ...log, runs: [run("aaaaaaa", 1)] },
			{ question: "final", resolve: (c) => c },
		),
	).toThrow("keeps no change after the baseline");
});
