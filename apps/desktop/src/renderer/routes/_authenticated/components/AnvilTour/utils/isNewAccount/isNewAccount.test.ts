import { expect, test } from "bun:test";
import { isNewAccount } from "./isNewAccount";

const now = Date.parse("2026-01-10T12:00:00Z");

test("only an account from the last day is new", () => {
	expect(isNewAccount("2026-01-10T11:59:00Z", now)).toBe(true);
	expect(isNewAccount(new Date("2026-01-09T13:00:00Z"), now)).toBe(true);
	expect(isNewAccount("2026-01-08T12:00:00Z", now)).toBe(false);
	expect(isNewAccount(null, now)).toBe(false);
});
