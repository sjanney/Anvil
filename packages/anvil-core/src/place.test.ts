import { describe, expect, test } from "bun:test";
import {
	DEFAULT_SPENDING_LIMITS,
	maxRunUsd,
	spendingProblem,
	sshTargetSchema,
} from "./place";

describe("spendingProblem", () => {
	const limits = { maxUsdPerMonth: 20, maxUsdPerRun: 5 };
	const none = { spentUsd: 0, reservedUsd: 0, limits };

	test("refuses every paid run until a person sets a limit", () => {
		expect(
			spendingProblem(0.01, { ...none, limits: DEFAULT_SPENDING_LIMITS }),
		).toBe("no_limit");
	});

	test("counts the full time limit of a run", () => {
		expect(spendingProblem(maxRunUsd(2.5, 120), none)).toBeNull();
		expect(spendingProblem(maxRunUsd(2.5, 121), none)).toBe("run_limit");
		expect(spendingProblem(Number.NaN, none)).toBe("run_limit");
	});

	test("counts what other paid runs can still spend", () => {
		expect(spendingProblem(4, { ...none, spentUsd: 10, reservedUsd: 7 })).toBe(
			"month_limit",
		);
	});
});

test("an SSH target cannot be an option or a command", () => {
	for (const target of ["me@lab-box", "lab-box", "me@10.0.0.4"])
		expect(sshTargetSchema.safeParse(target).success).toBe(true);
	for (const target of ["-oProxyCommand=x", "a b", "a;b", "$(x)", "a\nb"])
		expect(sshTargetSchema.safeParse(target).success).toBe(false);
});
