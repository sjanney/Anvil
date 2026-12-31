import { expect, test } from "bun:test";
import {
	isActiveRun,
	isCancelableRun,
	isUnfinishedRun,
	runStatuses,
	runTimeLimit,
} from "./run-spec";

test("a queued run can still change and be canceled, but is not active", () => {
	expect(runStatuses.filter(isUnfinishedRun)).toEqual([
		"queued",
		"running",
		"canceling",
	]);
	expect(runStatuses.filter(isActiveRun)).toEqual(["running", "canceling"]);
	expect(runStatuses.filter(isCancelableRun)).toEqual(["queued", "running"]);
	expect(isUnfinishedRun(undefined)).toBe(false);
});

test("a run can lower the time limit of its host, and cannot raise it", () => {
	const host = { maxRunMinutes: 60 };
	expect(runTimeLimit({}, host)).toBe(60);
	expect(runTimeLimit({ limits: { maxMinutes: 5 } }, host)).toBe(5);
	expect(runTimeLimit({ limits: { maxMinutes: 500 } }, host)).toBe(60);
});
